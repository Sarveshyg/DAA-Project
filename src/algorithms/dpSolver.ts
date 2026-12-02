import type { Cell, Direction, GridCoord } from './mazeGenerator'

export interface DpStep {
  row: number
  col: number
  state: 'visiting' | 'visited' | 'path'
}

export interface DpSolverResult {
  found: boolean
  path: GridCoord[]
  totalCost: number
  nodesEvaluated: number
  passes: number
  executionTimeMs: number
  steps: DpStep[]
}

interface NeighborOffset {
  dr: number
  dc: number
  dir: Direction
}

const DIRECTIONS: readonly NeighborOffset[] = [
  { dr: -1, dc: 0, dir: 'top' },
  { dr: 0, dc: 1, dir: 'right' },
  { dr: 1, dc: 0, dir: 'bottom' },
  { dr: 0, dc: -1, dir: 'left' },
]

export function solveMazeDP(
  grid: Cell[][],
  start: GridCoord = { row: 0, col: 0 },
  goal?: GridCoord,
): DpSolverResult {
  const rows = grid.length
  const cols = rows > 0 ? grid[0].length : 0
  if (rows === 0 || cols === 0) {
    return {
      found: false,
      path: [],
      totalCost: 0,
      nodesEvaluated: 0,
      passes: 0,
      executionTimeMs: 0,
      steps: [],
    }
  }

  const target: GridCoord = goal ?? { row: rows - 1, col: cols - 1 }
  const totalVertices = rows * cols

  const dist: number[][] = Array.from({ length: rows }, () =>
    new Array<number>(cols).fill(Infinity),
  )
  const parent: (GridCoord | null)[][] = Array.from({ length: rows }, () =>
    new Array<GridCoord | null>(cols).fill(null),
  )
  const steps: DpStep[] = []

  let nodesEvaluated = 0
  let passes = 0

  const startTime = performance.now()

  dist[start.row][start.col] = 0
  steps.push({ row: start.row, col: start.col, state: 'visited' })

  for (let k = 1; k < totalVertices; k++) {
    let updated = false
    passes = k

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const currentCost = dist[r][c]
        if (currentCost === Infinity) {
          continue
        }

        const cell = grid[r][c]
        for (const offset of DIRECTIONS) {
          if (cell.walls[offset.dir]) {
            continue
          }

          const nr = r + offset.dr
          const nc = c + offset.dc
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
            continue
          }

          nodesEvaluated++
          const candidateCost = currentCost + grid[nr][nc].weight
          if (candidateCost < dist[nr][nc]) {
            dist[nr][nc] = candidateCost
            parent[nr][nc] = { row: r, col: c }
            steps.push({ row: nr, col: nc, state: 'visited' })
            updated = true
          }
        }
      }
    }

    if (!updated) {
      break
    }
  }

  const found = dist[target.row][target.col] !== Infinity
  const path: GridCoord[] = []

  if (found) {
    let cursor: GridCoord | null = { row: target.row, col: target.col }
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
    totalCost: found ? dist[target.row][target.col] : 0,
    nodesEvaluated,
    passes,
    executionTimeMs,
    steps,
  }
}
