export type Direction = 'top' | 'right' | 'bottom' | 'left'

export interface CellWalls {
  top: boolean
  right: boolean
  bottom: boolean
  left: boolean
}

export interface Cell {
  row: number
  col: number
  walls: CellWalls
  weight: 1 | 5
}

export interface GridCoord {
  row: number
  col: number
}

export interface GenerationStep {
  type: 'visit' | 'carve' | 'backtrack' | 'braid'
  current: GridCoord
  next?: GridCoord
  direction?: Direction
}

export interface MazeGenerationOptions {
  rows: number
  cols: number
  braidFactor?: number
  weighted?: boolean
  start?: GridCoord
}

export interface MazeGenerationResult {
  grid: Cell[][]
  steps: GenerationStep[]
}

interface NeighborOffset {
  dr: number
  dc: number
  dir: Direction
  opposite: Direction
}

const DIRECTIONS: readonly NeighborOffset[] = [
  { dr: -1, dc: 0, dir: 'top', opposite: 'bottom' },
  { dr: 0, dc: 1, dir: 'right', opposite: 'left' },
  { dr: 1, dc: 0, dir: 'bottom', opposite: 'top' },
  { dr: 0, dc: -1, dir: 'left', opposite: 'right' },
]

function createEmptyGrid(rows: number, cols: number): Cell[][] {
  const grid: Cell[][] = new Array(rows)
  for (let r = 0; r < rows; r++) {
    const row: Cell[] = new Array(cols)
    for (let c = 0; c < cols; c++) {
      row[c] = {
        row: r,
        col: c,
        walls: {
          top: true,
          right: true,
          bottom: true,
          left: true,
        },
        weight: 1,
      }
    }
    grid[r] = row
  }
  return grid
}

function countWalls(cell: Cell): number {
  let count = 0
  if (cell.walls.top) count++
  if (cell.walls.right) count++
  if (cell.walls.bottom) count++
  if (cell.walls.left) count++
  return count
}

function applyBraid(
  grid: Cell[][],
  rows: number,
  cols: number,
  braidFactor: number,
  steps: GenerationStep[],
): void {
  const clampedFactor = Math.max(0, Math.min(0.3, braidFactor))
  if (clampedFactor <= 0) {
    return
  }

  const deadEnds: Cell[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (countWalls(grid[r][c]) === 3) {
        deadEnds.push(grid[r][c])
      }
    }
  }

  for (let i = deadEnds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = deadEnds[i]
    deadEnds[i] = deadEnds[j]
    deadEnds[j] = temp
  }

  for (const cell of deadEnds) {
    if (countWalls(cell) !== 3) {
      continue
    }
    if (Math.random() >= clampedFactor) {
      continue
    }

    const candidates: { neighbor: Cell; dir: Direction; opposite: Direction }[] = []
    const deadEndCandidates: { neighbor: Cell; dir: Direction; opposite: Direction }[] = []

    for (const offset of DIRECTIONS) {
      if (!cell.walls[offset.dir]) {
        continue
      }
      const nr = cell.row + offset.dr
      const nc = cell.col + offset.dc
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
        continue
      }
      const neighbor = grid[nr][nc]
      const entry = { neighbor, dir: offset.dir, opposite: offset.opposite }
      candidates.push(entry)
      if (countWalls(neighbor) === 3) {
        deadEndCandidates.push(entry)
      }
    }

    const pool = deadEndCandidates.length > 0 ? deadEndCandidates : candidates
    if (pool.length === 0) {
      continue
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)]
    cell.walls[chosen.dir] = false
    chosen.neighbor.walls[chosen.opposite] = false

    steps.push({
      type: 'braid',
      current: { row: cell.row, col: cell.col },
      next: { row: chosen.neighbor.row, col: chosen.neighbor.col },
      direction: chosen.dir,
    })
  }
}

function applyWeights(grid: Cell[][], rows: number, cols: number): void {
  const totalCells = rows * cols
  const targetWeightedCount = Math.round(totalCells * 0.25)
  const indices = new Array<number>(totalCells)
  for (let i = 0; i < totalCells; i++) {
    indices[i] = i
  }

  for (let i = 0; i < targetWeightedCount; i++) {
    const j = i + Math.floor(Math.random() * (totalCells - i))
    const temp = indices[i]
    indices[i] = indices[j]
    indices[j] = temp

    const idx = indices[i]
    const r = Math.floor(idx / cols)
    const c = idx % cols
    grid[r][c].weight = 5
  }
}

export function generateMaze(options: MazeGenerationOptions): MazeGenerationResult {
  const rows = Math.max(1, Math.floor(options.rows))
  const cols = Math.max(1, Math.floor(options.cols))
  const braidFactor = options.braidFactor ?? 0
  const weighted = options.weighted ?? false

  const startRow = Math.max(0, Math.min(rows - 1, options.start?.row ?? 0))
  const startCol = Math.max(0, Math.min(cols - 1, options.start?.col ?? 0))

  const grid = createEmptyGrid(rows, cols)
  const visited: boolean[][] = Array.from({ length: rows }, () =>
    new Array<boolean>(cols).fill(false),
  )
  const steps: GenerationStep[] = []
  const stack: GridCoord[] = []

  visited[startRow][startCol] = true
  stack.push({ row: startRow, col: startCol })
  steps.push({
    type: 'visit',
    current: { row: startRow, col: startCol },
  })

  while (stack.length > 0) {
    const current = stack[stack.length - 1]
    const unvisitedNeighbors: {
      row: number
      col: number
      dir: Direction
      opposite: Direction
    }[] = []

    for (const offset of DIRECTIONS) {
      const nr = current.row + offset.dr
      const nc = current.col + offset.dc
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited[nr][nc]) {
        unvisitedNeighbors.push({
          row: nr,
          col: nc,
          dir: offset.dir,
          opposite: offset.opposite,
        })
      }
    }

    if (unvisitedNeighbors.length > 0) {
      const chosen =
        unvisitedNeighbors[Math.floor(Math.random() * unvisitedNeighbors.length)]
      grid[current.row][current.col].walls[chosen.dir] = false
      grid[chosen.row][chosen.col].walls[chosen.opposite] = false
      visited[chosen.row][chosen.col] = true

      const nextCoord: GridCoord = { row: chosen.row, col: chosen.col }
      stack.push(nextCoord)
      steps.push({
        type: 'carve',
        current: { row: current.row, col: current.col },
        next: nextCoord,
        direction: chosen.dir,
      })
    } else {
      stack.pop()
      if (stack.length > 0) {
        const previous = stack[stack.length - 1]
        steps.push({
          type: 'backtrack',
          current: { row: current.row, col: current.col },
          next: { row: previous.row, col: previous.col },
        })
      } else {
        steps.push({
          type: 'backtrack',
          current: { row: current.row, col: current.col },
        })
      }
    }
  }

  applyBraid(grid, rows, cols, braidFactor, steps)

  if (weighted) {
    applyWeights(grid, rows, cols)
  }

  return { grid, steps }
}
