// Node frame shapes and sizes, shared by scripts/talent-trees.ts (which cuts
// the node sprites and blacks the nodes out of the tree image) and the tree
// component (which places the sprites and draws rings and lines).

export type Shape = 'round' | 'hex' | 'square' | 'diamond';

export const nodeShape = (type: string): Shape =>
	type.startsWith('ability')
		? type.startsWith('ability_choice')
			? 'round'
			: 'hex'
		: type.startsWith('tactical')
			? 'square'
			: type === 'broker_stimm'
				? 'diamond'
				: 'round';

/** Stat nodes are drawn far smaller than their layout size. */
export const isSmallNode = (type: string) => type === 'stat' || type === 'iconic';

/** How far a node's frame reaches from its centre, as a share of its size. */
export const nodeReach = (type: string) => (isSmallNode(type) ? 0.2 : 0.53);

/** A node's tile, the square its sprite fills, in layout units: a little larger than its frame. */
export const tileSize = (type: string, size: number) => size * nodeReach(type) * 2.1;

/** The icon's sprite, as a share of the tile's side, centred on it. */
export const ICON_SHARE = 0.56;

/** An outline in shares of the tile's side, from its top left. */
export type Outline = { circle: number } | { polygon: [number, number][] };

/** Where the tile's sprite is cut: the frame. */
export function frameOutline(shape: Shape): Outline {
	switch (shape) {
		case 'round':
			return { circle: 0.47 };
		case 'hex':
			return { polygon: [[0.26, 0.04], [0.74, 0.04], [0.98, 0.5], [0.74, 0.96], [0.26, 0.96], [0.02, 0.5]] };
		case 'square':
			return { polygon: [[0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]] };
		case 'diamond':
			return { polygon: [[0.5, 0.02], [0.98, 0.5], [0.5, 0.98], [0.02, 0.5]] };
	}
}

/** Where the icon's sprite is cut, inside the frame, so it can light up alone. */
export function iconOutline(shape: Shape): Outline {
	switch (shape) {
		case 'round':
			return { circle: 0.25 };
		case 'hex':
			return { polygon: [[0.36, 0.24], [0.64, 0.24], [0.78, 0.5], [0.64, 0.76], [0.36, 0.76], [0.22, 0.5]] };
		case 'square':
			return { polygon: [[0.23, 0.23], [0.77, 0.23], [0.77, 0.77], [0.23, 0.77]] };
		case 'diamond':
			return { polygon: [[0.5, 0.24], [0.76, 0.5], [0.5, 0.76], [0.24, 0.5]] };
	}
}
