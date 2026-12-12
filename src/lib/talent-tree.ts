// The in-game talent trees: layout, and the rules for choosing nodes, after
// NodeBuilderViewBase._node_availability_status and TalentBuilderView in the
// game's scripts. scripts/talent-trees.ts generates the data and images.
//
// A build is a list of chosen node ids. Dauntless's ability choice nodes are
// chosen into one of their slots (combat ability or blitz): theirs are written
// id:index, the index into the node's choices.

import treeData from './data/talent-trees.json';

export interface TreeNode {
	id: string;
	/** Undefined for a start node that gives no talent. */
	talent?: string;
	type: string;
	/** Centre, in layout units from the image's top left. */
	x: number;
	y: number;
	size: number;
	parents: string[];
	/** Where lines to children leave from, from the centre. */
	connector?: [number, number];
	/** The line from a parent is drawn only once the parent is chosen. */
	hiddenLink?: boolean;
	slot?: string;
	/** Slots the node can be chosen into. */
	choices?: string[];
	/** One node of the group at most. */
	exclusive?: string;
	/** A talent that can't be taken alongside this node. */
	incompatible?: string;
}

export interface Tree {
	archetype: string;
	/** Points to spend. */
	points: number;
	/**
	 * Size in layout units of the tree's image (assets/talent-trees/<archetype>.webp),
	 * and the image's pixels per unit.
	 */
	width: number;
	height: number;
	imageScale: number;
	colors: { chosen: string; glow: string; available: string };
	nodes: TreeNode[];
	byId: ReadonlyMap<string, TreeNode>;
	children: ReadonlyMap<string, string[]>;
	start: TreeNode;
	talents: Readonly<Record<string, { name: string; description: string }>>;
}

type RawTree = Omit<Tree, 'archetype' | 'byId' | 'children' | 'start'>;

const trees = new Map<string, Tree>();

export const TREE_ARCHETYPES = Object.keys(treeData.trees);

/** An archetype's tree, or undefined for one without. */
export function talentTree(archetype: string): Tree | undefined {
	const cached = trees.get(archetype);
	if (cached) return cached;
	const raw = (treeData.trees as unknown as Record<string, RawTree>)[archetype];
	if (!raw) return undefined;
	const byId = new Map(raw.nodes.map((n) => [n.id, n]));
	const children = new Map<string, string[]>(raw.nodes.map((n) => [n.id, []]));
	for (const n of raw.nodes) for (const p of n.parents) children.get(p)!.push(n.id);
	const tree: Tree = {
		...raw,
		archetype,
		byId,
		children,
		start: raw.nodes.find((n) => n.type === 'start')!
	};
	trees.set(archetype, tree);
	return tree;
}

/** Chosen node ids to the choice index (0 for nodes without choices). In the order chosen. */
export type Picks = ReadonlyMap<string, number>;

export const encodePicks = (picks: Picks, tree: Tree): string[] =>
	[...picks].map(([id, choice]) => (tree.byId.get(id)?.choices ? `${id}:${choice}` : id));

export function decodePicks(entries: readonly string[]): Map<string, number> {
	const picks = new Map<string, number>();
	for (const e of entries) {
		const [id, choice] = e.split(':');
		if (!picks.has(id)) picks.set(id, Number(choice) || 0);
	}
	return picks;
}

export const pointsSpent = (picks: Picks) => picks.size;

/** The slot a chosen node fills, if it fills one. */
function slotOf(node: TreeNode, choice: number): string | undefined {
	return node.choices ? node.choices[choice] : node.slot;
}

/** The choices of a node whose slots no other chosen node fills. */
export function freeChoices(tree: Tree, picks: Picks, id: string): number[] {
	const node = tree.byId.get(id);
	if (!node?.choices) return [];
	const taken = new Set<string>();
	for (const [other, choice] of picks) {
		const n = tree.byId.get(other);
		const slot = other !== id && n ? slotOf(n, choice) : undefined;
		if (slot) taken.add(slot);
	}
	return node.choices.flatMap((slot, i) => (taken.has(slot) ? [] : [i]));
}

export type NodeStatus =
	| { kind: 'chosen' }
	| { kind: 'available' }
	| { kind: 'locked'; reason: 'path' | 'points' | 'slot' }
	| { kind: 'locked'; reason: 'exclusive' | 'incompatible'; by: string };

/** Whether a node is chosen, can be chosen, or why not. */
export function nodeStatus(tree: Tree, picks: Picks, id: string): NodeStatus {
	const node = tree.byId.get(id);
	if (!node) return { kind: 'locked', reason: 'path' };
	if (node.type === 'start' || picks.has(id)) return { kind: 'chosen' };
	for (const other of picks.keys()) {
		const n = tree.byId.get(other);
		if (!n) continue;
		if (node.exclusive && n.exclusive === node.exclusive) return { kind: 'locked', reason: 'exclusive', by: other };
		if ((node.incompatible && n.talent === node.incompatible) || (n.incompatible && n.incompatible === node.talent))
			return { kind: 'locked', reason: 'incompatible', by: other };
	}
	if (node.choices && !freeChoices(tree, picks, id).length) return { kind: 'locked', reason: 'slot' };
	// Chosen nodes always connect to the start (toggle keeps it so).
	if (!node.parents.some((p) => p === tree.start.id || picks.has(p))) return { kind: 'locked', reason: 'path' };
	if (pointsSpent(picks) >= tree.points) return { kind: 'locked', reason: 'points' };
	return { kind: 'available' };
}

/** The chosen nodes still connected to the start through chosen nodes, in the order chosen. */
function connected(tree: Tree, picks: Picks): Map<string, number> {
	const reached = new Set([tree.start.id]);
	const queue = [tree.start.id];
	while (queue.length) {
		for (const child of tree.children.get(queue.shift()!) ?? []) {
			if (!reached.has(child) && picks.has(child)) {
				reached.add(child);
				queue.push(child);
			}
		}
	}
	return new Map([...picks].filter(([id]) => reached.has(id)));
}

/**
 * Chooses a node, or unchooses a chosen one along with every node that then
 * no longer connects to the start. Choosing a node that isn't available does
 * nothing. A choice node takes the given choice if free, else its first free.
 */
export function togglePick(tree: Tree, picks: Picks, id: string, choice?: number): Map<string, number> {
	if (picks.has(id)) {
		const rest = new Map(picks);
		rest.delete(id);
		return connected(tree, rest);
	}
	if (nodeStatus(tree, picks, id).kind !== 'available') return new Map(picks);
	const free = freeChoices(tree, picks, id);
	const pick = choice !== undefined && free.includes(choice) ? choice : (free[0] ?? 0);
	return new Map(picks).set(id, pick);
}

/** Moves a chosen choice node to another of its choices, if that slot is free. */
export function setChoice(tree: Tree, picks: Picks, id: string, choice: number): Map<string, number> {
	if (!picks.has(id) || !freeChoices(tree, picks, id).includes(choice)) return new Map(picks);
	return new Map(picks).set(id, choice);
}

/** The other chosen nodes unchoosing this one would also unchoose. */
export function removalCascade(tree: Tree, picks: Picks, id: string): string[] {
	if (!picks.has(id)) return [];
	const rest = new Map(picks);
	rest.delete(id);
	const kept = connected(tree, rest);
	return [...rest.keys()].filter((other) => !kept.has(other));
}

/**
 * A build from untrusted input: unknown nodes dropped, then, one at a time,
 * the first node given that the rules allow is chosen, until none is left, so
 * a list out of tree order still loads, keeping its order as the priority.
 */
export function sanitizePicks(tree: Tree, entries: readonly string[]): Map<string, number> {
	let wanted = [...decodePicks(entries)].filter(([id]) => tree.byId.has(id) && id !== tree.start.id);
	let picks = new Map<string, number>();
	for (;;) {
		const next = wanted.findIndex(([id]) => nodeStatus(tree, picks, id).kind === 'available');
		if (next < 0) return picks;
		const [id, choice] = wanted[next];
		picks = togglePick(tree, picks, id, choice);
		wanted = wanted.filter((_, i) => i !== next);
	}
}

/**
 * The talents a build gives, with how many of its nodes give each (base stat
 * nodes sit on a tree several times). The start node's talent counts unless a
 * chosen node fills its slot (Veteran's default ability).
 */
export function treeTalents(tree: Tree, picks: Picks): Record<string, number> {
	const out: Record<string, number> = {};
	const slots = new Set<string>();
	for (const [id, choice] of picks) {
		const n = tree.byId.get(id);
		if (!n) continue;
		if (n.talent) out[n.talent] = (out[n.talent] ?? 0) + 1;
		const slot = slotOf(n, choice);
		if (slot) slots.add(slot);
	}
	const { talent, slot } = tree.start;
	if (talent && !(slot && slots.has(slot))) out[talent] = (out[talent] ?? 0) + 1;
	return out;
}
