import './vendor/dexie.js';

// We rely on Dexie attached to window if imported as a module, or just global
const db = new Dexie("KnowledgeGraphDB");
db.version(1).stores({
  nodes: 'id, label, type, timestamp, lastAccessed', // embedding and summary stored dynamically
  edges: 'id, source, target'
});

export const ARCHIVE_TIMEOUT_MS = 30 * 24 * 60 * 60 * 1000;

export async function addNode(nodeObj) {
  nodeObj.timestamp = Date.now();
  nodeObj.lastAccessed = Date.now();
  await db.nodes.put(nodeObj);
}

export async function updateNodeAccess(id) {
  const n = await db.nodes.get(id);
  if(n) {
    n.lastAccessed = Date.now();
    await db.nodes.put(n);
  }
}

export async function addEdge(sourceId, targetId, label) {
  const id = `${sourceId}-${targetId}`;
  await db.edges.put({ id, source: sourceId, target: targetId, label });
}

export async function getAllData() {
  const nodes = await db.nodes.toArray();
  const edges = await db.edges.toArray();
  return { nodes, edges };
}

function cosineSimilarity(vecA, vecB) {
  if(!vecA || !vecB) return 0;
  let dotProduct = 0, normA = 0, normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function findSimilarNodes(embedding, threshold = 0.75, limit = 5) {
  if (!embedding) return [];
  const allNodes = await db.nodes.toArray();
  const scored = allNodes.map(n => ({
    node: n,
    score: cosineSimilarity(embedding, n.embedding)
  })).filter(n => n.score >= threshold);
  
  scored.sort((a,b) => b.score - a.score);
  return scored.slice(0, limit);
}
