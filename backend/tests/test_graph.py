"""The explorer's routes, compared with a graph built from the generator's edges."""

from collections import defaultdict, deque

import pytest

from app.schemas.users import Role

API = "/api/v1/graph"
IDENTITY = {"USES_DEVICE", "ACCESSED_FROM", "LOCATED_AT", "ASSOCIATED_WITH"}
ALL_KINDS = ["customer", "account", "transaction", "merchant", "device", "address", "alert", "case", "evidence"]


@pytest.fixture
def client(seeded, sign_in):
    return sign_in(Role.AUDITOR)[0]


@pytest.fixture(scope="module")
def neighbours(dataset):
    """Record -> neighbours, without the alerts that the risk engine added."""

    def build(types=None):
        links = defaultdict(set)
        for name, start, end, _ in dataset.edges:
            if types is None or name in types:
                links[start].add(end)
                links[end].add(start)
        return links

    return build


def distances(links, start, depth):
    found, queue = {start: 0}, deque([start])
    while queue:
        here = queue.popleft()
        if found[here] < depth:
            for other in links[here] - found.keys():
                found[other] = found[here] + 1
                queue.append(other)
    return found


def explore(client, **values):
    body = {"kind": "customer", "id": "C-00001", "kinds": ALL_KINDS[:6], "limit": 300, **values}
    response = client.post(f"{API}/neighbourhood", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def test_a_login_is_required(anonymous):
    assert anonymous.get(f"{API}/totals").status_code == 401
    assert anonymous.get(f"{API}/search", params={"q": "vic"}).status_code == 401
    assert anonymous.post(f"{API}/neighbourhood", json={}).status_code == 401
    assert anonymous.post("/api/v1/lab/queries/traverse/run", json={}).status_code == 401


@pytest.mark.parametrize("depth", [1, 2])
def test_neighbourhood_is_the_real_one(client, neighbours, depth):
    graph = explore(client, depth=depth)
    assert not graph["truncated"]
    assert {node["id"]: node["depth"] for node in graph["nodes"]} == distances(neighbours(), "C-00001", depth)
    keys = {node["key"] for node in graph["nodes"]}
    assert graph["root"] in keys
    assert all(edge["source"] in keys and edge["target"] in keys for edge in graph["edges"])
    assert len({edge["key"] for edge in graph["edges"]}) == len(graph["edges"])


def test_every_edge_between_shown_vertices_is_present(client, dataset):
    graph = explore(client, depth=2)
    name = {node["key"]: node["id"] for node in graph["nodes"]}
    shown = set(name.values())
    expected = sorted((kind, a, b) for kind, a, b, _ in dataset.edges if a in shown and b in shown)
    assert sorted((edge["type"], name[edge["source"]], name[edge["target"]]) for edge in graph["edges"]) == expected


def test_kinds_limit_the_walk(client):
    graph = explore(client, depth=3, kinds=["account"])
    assert {node["kind"] for node in graph["nodes"]} == {"customer", "account"}
    # The start is shown even when its own kind is switched off.
    assert [node["id"] for node in graph["nodes"] if node["kind"] == "customer"] == ["C-00001"]


def test_large_neighbourhoods_are_cut_at_the_far_end(client):
    small, large = explore(client, depth=4, limit=30), explore(client, depth=1)
    assert small["truncated"] and len(small["nodes"]) == 30
    assert {node["id"] for node in large["nodes"]} <= {node["id"] for node in small["nodes"]}


def test_expanding_adds_only_what_is_new(client):
    first = explore(client, depth=1)
    known = {node["key"]: node for node in first["nodes"]}
    account = next(node for node in first["nodes"] if node["kind"] == "account")
    more = explore(client, kind="account", id=account["id"], known=list(known), kinds=ALL_KINDS)
    new = {node["key"] for node in more["nodes"]}
    assert new and not new & known.keys()
    assert len(new | known.keys()) >= account["degree"]
    assert all({edge["source"], edge["target"]} <= new | known.keys() for edge in more["edges"])


def test_unknown_and_invalid_requests(client):
    def status(**values):
        body = {"kind": "customer", "id": "C-00001", "kinds": ["account"], **values}
        return client.post(f"{API}/neighbourhood", json=body).status_code

    assert status(id="nobody") == 404
    assert status(id="' OR 1=1 --") == 404
    for wrong in ({"depth": 5}, {"depth": 0}, {"limit": 100_000}, {"kinds": []}, {"kinds": ["ApplicationUser"]}):
        assert status(**wrong) == 422
    assert status(known=["#5:0); DELETE VERTEX Customer"]) == 422


@pytest.mark.parametrize(("route", "types"), [("identity", IDENTITY), ("money", {"OWNS", "TRANSFERS_TO", "PAYS"})])
def test_path_is_a_shortest_one(client, neighbours, dataset, route, types):
    links = neighbours(types)
    # A customer who is connected to others in this way, and somebody as far away as possible.
    customers = [row["customerId"] for row in dataset.vertices["Customer"]]
    reaches = ((start, distances(links, start, 12)) for start in customers)
    start, reach = next((s, r) for s, r in reaches if sum(key in r for key in customers) > 2)
    far = max((key for key in customers if key in reach), key=lambda key: (reach[key], key))
    params = {"fromKind": "customer", "fromId": start, "toKind": "customer", "toId": far, "route": route}
    path = client.get(f"{API}/path", params=params).json()
    assert path["found"] and len(path["steps"]) - 1 == reach[far] > 0
    stations = {node["key"]: node["id"] for node in path["nodes"]}
    order = [stations[key] for key in path["steps"]]
    assert order[0] == start and order[-1] == far
    assert all(b in links[a] for a, b in zip(order, order[1:], strict=False))
    assert {edge["type"] for edge in path["edges"]} <= types


def test_no_path_is_an_answer(client, neighbours, dataset):
    reach = distances(neighbours(IDENTITY), "C-00001", 1000)
    other = next(row["customerId"] for row in dataset.vertices["Customer"] if row["customerId"] not in reach)
    params = {"fromKind": "customer", "fromId": "C-00001", "toKind": "customer", "toId": other, "route": "identity"}
    path = client.get(f"{API}/path", params=params).json()
    assert not path["found"] and path["edges"] == [] and len(path["nodes"]) == 2
    assert client.get(f"{API}/path", params={**params, "toId": "C-00001"}).status_code == 422
    assert client.get(f"{API}/path", params={**params, "toId": "nobody"}).status_code == 404
    assert client.get(f"{API}/path", params={**params, "route": "x'] DELETE"}).status_code == 422


def test_search_and_totals(client, dataset):
    hits = client.get(f"{API}/search", params={"q": "D-00001"}).json()
    assert {"kind": "device", "id": "D-00001", "label": "D-00001"} in hits
    totals = client.get(f"{API}/totals").json()
    assert totals["nodes"]["transaction"] == len(dataset.vertices["Transaction"])
    assert totals["edges"]["USES_DEVICE"] == sum(edge[0] == "USES_DEVICE" for edge in dataset.edges)
    assert totals["nodes"]["alert"] > 0
