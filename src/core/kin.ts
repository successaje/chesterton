/**
 * Technology families, so "move sessions to DynamoDB" is recognised as the
 * same kind of choice as "MongoDB", which a fence rejected.
 *
 * Small and hand-written on purpose: every match must be explainable in one
 * sentence ("DynamoDB is a document database, like MongoDB"). Names are
 * matched as whole phrases after the matcher's normalisation.
 */

export interface Family {
  /** Shown to people: "a document database". */
  label: string;
  /** Broader group, for weaker "a different tool for the same job" matches. */
  group: 'datastore' | 'api' | 'messaging' | 'frontend' | 'infrastructure' | 'language';
  members: string[];
}

export const FAMILIES: Family[] = [
  {
    label: 'a document database',
    group: 'datastore',
    members: ['mongodb', 'mongo', 'mongoose', 'dynamodb', 'dynamo', 'couchdb', 'couchbase', 'firestore', 'cosmosdb', 'cosmos db', 'documentdb', 'ravendb', 'document database', 'document store', 'document db', 'nosql'],
  },
  {
    label: 'a relational database',
    group: 'datastore',
    members: ['postgres', 'postgresql', 'mysql', 'mariadb', 'sqlite', 'sql server', 'mssql', 'cockroachdb', 'cockroach', 'relational database'],
  },
  {
    label: 'a key-value store or cache',
    group: 'datastore',
    members: ['redis', 'valkey', 'memcached', 'memcache', 'keydb', 'dragonfly', 'etcd', 'key value store', 'key-value store'],
  },
  {
    label: 'a search engine',
    group: 'datastore',
    members: ['elasticsearch', 'opensearch', 'solr', 'algolia', 'meilisearch', 'typesense'],
  },
  {
    label: 'an API style',
    group: 'api',
    members: ['graphql', 'grpc', 'trpc', 'soap', 'json-rpc', 'jsonrpc', 'falcor', 'odata', 'apollo'],
  },
  {
    label: 'a message queue or event stream',
    group: 'messaging',
    members: ['kafka', 'rabbitmq', 'sqs', 'sns', 'pubsub', 'pub sub', 'nats', 'kinesis', 'activemq', 'pulsar', 'eventbridge', 'redpanda'],
  },
  {
    label: 'a frontend framework',
    group: 'frontend',
    members: ['react', 'vue', 'angular', 'svelte', 'preact', 'next.js', 'nextjs', 'nuxt'],
  },
  {
    label: 'a container platform',
    group: 'infrastructure',
    members: ['kubernetes', 'k8s', 'nomad', 'ecs', 'fargate', 'docker swarm', 'openshift'],
  },
  {
    label: 'a serverless platform',
    group: 'infrastructure',
    members: ['lambda', 'cloud functions', 'cloud run', 'azure functions'],
  },
  {
    label: 'a programming language',
    group: 'language',
    members: ['rust', 'golang', 'kotlin', 'scala', 'elixir', 'python', 'ruby', 'java', 'typescript', 'javascript', 'php', 'csharp'],
  },
];

/** Families a phrase belongs to (by name or alias). */
export function familiesOf(phrase: string): Family[] {
  const p = phrase.trim().toLowerCase();
  return FAMILIES.filter((f) => f.members.includes(p));
}
