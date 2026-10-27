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

export function generateMaze(options: MazeGenerationOptions): MazeGenerationResult {
  const rows = options.rows
  const cols = options.cols
  const grid = createEmptyGrid(rows, cols)
  const visited: boolean[][] = Array.from({ length: rows }, () =>
    new Array<boolean>(cols).fill(false),
  )
  const steps: GenerationStep[] = []
  const stack: GridCoord[] = []

  visited[0][0] = true
  stack.push({ row: 0, col: 0 })
  steps.push({ type: 'visit', current: { row: 0, col: 0 } })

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

  return { grid, steps }
}
