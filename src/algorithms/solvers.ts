import type { Cell, Direction, GridCoord } from './mazeGenerator'

export type SolverCellState = 'visiting' | 'visited' | 'backtracked' | 'path'

export interface SolverStep {
  row: number
  col: number
  state: SolverCellState
}

export interface SolverMetrics {
  executionTimeMs: number
  nodesVisited: number
  pathLength: number
  totalCost: number
}

export interface SolverResult {
  found: boolean
  path: GridCoord[]
  steps: SolverStep[]
  metrics: SolverMetrics
}

interface NeighborOffset {
  dr: number
  dc: number
  dir: Direction
}

const DIRECTIONS: readonly NeighborOffset[] = [
  { dr: 0, dc: 1, dir: 'right' },
  { dr: 1, dc: 0, dir: 'bottom' },
  { dr: 0, dc: -1, dir: 'left' },
  { dr: -1, dc: 0, dir: 'top' },
]

interface DFSFrame {
  row: number
  col: number
  nextDirIndex: number
}

interface HeapNode {
  row: number
  col: number
  cost: number
}

class MinHeap {
  private data: HeapNode[] = []

  get size(): number {
    return this.data.length
  }

  push(node: HeapNode): void {
    this.data.push(node)
    this.bubbleUp(this.data.length - 1)
  }

  pop(): HeapNode | undefined {
    const length = this.data.length
    if (length === 0) {
      return undefined
    }
    const top = this.data[0]
    const last = this.data.pop()!
    if (length > 1) {
      this.data[0] = last
      this.sinkDown(0)
    }
    return top
  }

  private bubbleUp(index: number): void {
    const node = this.data[index]
    while (index > 0) {
      const parentIndex = (index - 1) >> 1
      const parent = this.data[parentIndex]
      if (node.cost >= parent.cost) {
        break
      }
      this.data[index] = parent
      index = parentIndex
    }
    this.data[index] = node
  }

  private sinkDown(index: number): void {
    const length = this.data.length
    const node = this.data[index]
    while (true) {
      const leftIndex = (index << 1) + 1
      const rightIndex = leftIndex + 1
      let smallestIndex = index

      if (leftIndex < length && this.data[leftIndex].cost < this.data[smallestIndex].cost) {
        smallestIndex = leftIndex
      }
      if (rightIndex < length && this.data[rightIndex].cost < this.data[smallestIndex].cost) {
        smallestIndex = rightIndex
      }
      if (smallestIndex === index) {
        break
      }
      this.data[index] = this.data[smallestIndex]
      index = smallestIndex
    }
    this.data[index] = node
  }
}

export function solveDFS(grid: Cell[][]): SolverResult {
  const rows = grid.length
  const cols = rows > 0 ? grid[0].length : 0
  if (rows === 0 || cols === 0) {
    return {
      found: false,
      path: [],
      steps: [],
      metrics: {
        executionTimeMs: 0,
        nodesVisited: 0,
        pathLength: 0,
        totalCost: 0,
      },
    }
  }

  const targetRow = rows - 1
  const targetCol = cols - 1
  const visited: boolean[][] = Array.from({ length: rows }, () =>
    new Array<boolean>(cols).fill(false),
  )
  const steps: SolverStep[] = []
  const stack: DFSFrame[] = []
  let nodesVisited = 0
  let found = false

  const startTime = performance.now()

  visited[0][0] = true
  nodesVisited++
  stack.push({ row: 0, col: 0, nextDirIndex: 0 })
  steps.push({ row: 0, col: 0, state: 'visiting' })

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]
    if (frame.row === targetRow && frame.col === targetCol) {
      steps.push({ row: frame.row, col: frame.col, state: 'visited' })
      found = true
      break
    }

    if (frame.nextDirIndex >= DIRECTIONS.length) {
      stack.pop()
      steps.push({ row: frame.row, col: frame.col, state: 'backtracked' })
      if (stack.length > 0) {
        const parent = stack[stack.length - 1]
        steps.push({ row: parent.row, col: parent.col, state: 'visiting' })
      }
      continue
    }

    const offset = DIRECTIONS[frame.nextDirIndex]
    frame.nextDirIndex++

    if (grid[frame.row][frame.col].walls[offset.dir]) {
      continue
    }

    const nr = frame.row + offset.dr
    const nc = frame.col + offset.dc
    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || visited[nr][nc]) {
      continue
    }

    steps.push({ row: frame.row, col: frame.col, state: 'visited' })
    visited[nr][nc] = true
    nodesVisited++
    stack.push({ row: nr, col: nc, nextDirIndex: 0 })
    steps.push({ row: nr, col: nc, state: 'visiting' })
  }

  const path: GridCoord[] = found
    ? stack.map((frame) => ({ row: frame.row, col: frame.col }))
    : []

  let totalCost = 0
  for (let i = 0; i < path.length; i++) {
    const coord = path[i]
    if (i > 0) {
      totalCost += grid[coord.row][coord.col].weight
    }
    steps.push({ row: coord.row, col: coord.col, state: 'path' })
  }

  const executionTimeMs = performance.now() - startTime

  return {
    found,
    path,
    steps,
    metrics: {
      executionTimeMs,
      nodesVisited,
      pathLength: found ? path.length - 1 : 0,
      totalCost,
    },
  }
}

export function solveDijkstra(grid: Cell[][]): SolverResult {
  const rows = grid.length
  const cols = rows > 0 ? grid[0].length : 0
  if (rows === 0 || cols === 0) {
    return {
      found: false,
      path: [],
      steps: [],
      metrics: {
        executionTimeMs: 0,
        nodesVisited: 0,
        pathLength: 0,
        totalCost: 0,
      },
    }
  }

  const targetRow = rows - 1
  const targetCol = cols - 1
  const dist: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(cols).fill(Infinity),
  )
  const settled: boolean[][] = Array.from({ length: rows }, () =>
    new Array<boolean>(cols).fill(false),
  )
  const parent: (GridCoord | null)[][] = Array.from({ length: rows }, () =>
    new Array<GridCoord | null>(cols).fill(null),
  )
  const steps: SolverStep[] = []
  const heap = new MinHeap()
  let nodesVisited = 0
  let found = false

  const startTime = performance.now()

  dist[0][0] = 0
  heap.push({ row: 0, col: 0, cost: 0 })
  steps.push({ row: 0, col: 0, state: 'visiting' })

  while (heap.size > 0) {
    const current = heap.pop()!
    if (settled[current.row][current.col]) {
      continue
    }

    settled[current.row][current.col] = true
    nodesVisited++
    steps.push({ row: current.row, col: current.col, state: 'visited' })

    if (current.row === targetRow && current.col === targetCol) {
      found = true
      break
    }

    const cell = grid[current.row][current.col]
    for (const offset of DIRECTIONS) {
      if (cell.walls[offset.dir]) {
        continue
      }

      const nr = current.row + offset.dr
      const nc = current.col + offset.dc
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || settled[nr][nc]) {
        continue
      }

      const newCost = current.cost + grid[nr][nc].weight
      if (newCost < dist[nr][nc]) {
        dist[nr][nc] = newCost
        parent[nr][nc] = { row: current.row, col: current.col }
        heap.push({ row: nr, col: nc, cost: newCost })
        steps.push({ row: nr, col: nc, state: 'visiting' })
      }
    }
  }

  const path: GridCoord[] = []
  if (found) {
    let cursor: GridCoord | null = { row: targetRow, col: targetCol }
    while (cursor !== null) {
      path.push(cursor)
      cursor = parent[cursor.row][cursor.col]
    }
    path.reverse()

    for (const coord of path) {
      steps.push({ row: coord.row, col: coord.col, state: 'path' })
    }
  }

  const executionTimeMs = performance.now() - startTime

  return {
    found,
    path,
    steps,
    metrics: {
      executionTimeMs,
      nodesVisited,
      pathLength: found ? path.length - 1 : 0,
      totalCost: found ? dist[targetRow][targetCol] : 0,
    },
  }
}
