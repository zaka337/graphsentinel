-- 02 SCHEMA CREATION (DDL: CREATE CLASS, ALTER CLASS, DROP CLASS, inheritance)
-- V is OrientDB's root vertex class, E its root edge class.
-- A class that extends neither is a plain document class.

-- @title Abstract base classes
-- Purpose: shared attributes are defined once and inherited. ABSTRACT classes cannot hold records.
-- Benefit: SELECT FROM Relationship reads every business edge polymorphically.
CREATE CLASS GraphEntity IF NOT EXISTS EXTENDS V ABSTRACT;
CREATE CLASS Relationship IF NOT EXISTS EXTENDS E ABSTRACT;

-- @title Vertex classes: financial network
CREATE CLASS Customer IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Account IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Transaction IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Merchant IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Device IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS IPAddress IF NOT EXISTS EXTENDS GraphEntity;

-- @title Vertex classes: investigation workflow
CREATE CLASS Alert IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Investigation IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Investigator IF NOT EXISTS EXTENDS GraphEntity;
CREATE CLASS Evidence IF NOT EXISTS EXTENDS GraphEntity;

-- @title Two groups that cut across the vertex classes (multiple inheritance)
-- Purpose: an edge can then name exactly the classes it may touch (script 03). Money is received by an
-- Account or a Merchant; risk is assessed for a Customer, an Account or a Transaction.
CREATE CLASS MoneyReceiver IF NOT EXISTS ABSTRACT;
CREATE CLASS RiskSubject IF NOT EXISTS ABSTRACT;
ALTER CLASS Account SUPERCLASSES GraphEntity, MoneyReceiver, RiskSubject;
ALTER CLASS Merchant SUPERCLASSES GraphEntity, MoneyReceiver;
ALTER CLASS Customer SUPERCLASSES GraphEntity, RiskSubject;
ALTER CLASS Transaction SUPERCLASSES GraphEntity, RiskSubject;

-- @title Edge classes: ownership and money flow
CREATE CLASS OWNS IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS INITIATED IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS RECEIVED_BY IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS TRANSFERS_TO IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS PAYS IF NOT EXISTS EXTENDS Relationship;

-- @title Edge classes: access and association
CREATE CLASS USES_DEVICE IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS ACCESSED_FROM IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS LOCATED_AT IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS ASSOCIATED_WITH IF NOT EXISTS EXTENDS Relationship;

-- @title Edge classes: investigation workflow
CREATE CLASS GENERATED_ALERT IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS INVESTIGATED_IN IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS ASSIGNED_TO IF NOT EXISTS EXTENDS Relationship;
CREATE CLASS CONTAINS_EVIDENCE IF NOT EXISTS EXTENDS Relationship;

-- @title Document classes
-- Purpose: records that are looked up or appended, never traversed, stay out of the graph.
CREATE CLASS ApplicationUser IF NOT EXISTS;
CREATE CLASS UserSession IF NOT EXISTS;
CREATE CLASS AuditEvent IF NOT EXISTS;
CREATE CLASS RiskAssessment IF NOT EXISTS;
CREATE CLASS RiskRule IF NOT EXISTS;
CREATE CLASS BenchmarkRun IF NOT EXISTS;

-- @title ALTER CLASS and DROP CLASS on a scratch class
DROP CLASS SchemaDemo IF EXISTS UNSAFE;
DROP CLASS SchemaDemoRenamed IF EXISTS UNSAFE;
CREATE CLASS SchemaDemo EXTENDS GraphEntity;
ALTER CLASS SchemaDemo NAME SchemaDemoRenamed;
ALTER CLASS SchemaDemoRenamed CUSTOM purpose = 'ALTER CLASS demonstration';
DROP CLASS SchemaDemoRenamed;

-- @title An abstract class refuses records
-- @expect-error
CREATE VERTEX GraphEntity SET note = 'must fail';

-- @title Vertex classes in the schema
-- Expected: the 10 concrete vertex classes.
-- @expect-rows 10
SELECT name, superClass FROM (SELECT expand(classes) FROM metadata:schema) WHERE superClass = 'GraphEntity' ORDER BY name;

-- @title Edge classes in the schema
-- Expected: the 13 concrete edge classes.
-- @expect-rows 13
SELECT name, superClass FROM (SELECT expand(classes) FROM metadata:schema) WHERE superClass = 'Relationship' ORDER BY name;
