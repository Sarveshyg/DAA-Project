import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, RotateCcw, Shuffle } from 'lucide-react'
import {
  generateMaze,
  type Cell,
  type Direction,
  type GenerationStep,
  type GridCoord,
} from './algorithms/mazeGenerator'
import {
  solveDFS,
  solveDijkstra,
  type SolverCellState,
  type SolverResult,
  type SolverStep,
} from './algorithms/solvers'
import {
  CELL_STATE_BACKTRACKED,
  CELL_STATE_PATH,
  CELL_STATE_VISITED,
  CELL_STATE_VISITING,
  MazeCanvas,
} from './components/MazeCanvas'
import { ComplexityBenchmark } from './components/ComplexityBenchmark'
import { DpSolverTab } from './components/DpSolverTab'

type GridSizeOption = 15 | 30 | 50 | 80
type AppPhase = 'idle' | 'generating' | 'racing' | 'paused' | 'finished'
type DashboardTab = 'race' | 'dp' | 'benchmark'

const GRID_SIZES: readonly GridSizeOption[] = [15, 30, 50, 80]

const OPPOSITE_DIRECTION: Record<Direction, Direction> = {
  top: 'bottom',
  right: 'left',
  bottom: 'top',
  left: 'right',
}

function createWalledGridFromWeights(sourceGrid: Cell[][]): Cell[][] {
  return sourceGrid.map((row) =>
    row.map((cell) => ({
      row: cell.row,
      col: cell.col,
      walls: {
        top: true,
        right: true,
        bottom: true,
        left: true,
      },
      weight: cell.weight,
    })),
  )
}

function mapSolverState(state: SolverCellState): number {
  switch (state) {
    case 'visiting':
      return CELL_STATE_VISITING
    case 'visited':
      return CELL_STATE_VISITED
    case 'backtracked':
      return CELL_STATE_BACKTRACKED
    case 'path':
      return CELL_STATE_PATH
  }
}

function clearFrontierStates(states: Uint8Array): void {
  for (let i = 0; i < states.length; i++) {
    if (states[i] === CELL_STATE_VISITING) {
      states[i] = CELL_STATE_VISITED
    }
  }
}

interface LiveStats {
  dfsVisitedLive: number
  dijkstraVisitedLive: number
  dfsDone: boolean
  dijkstraDone: boolean
}

export function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('race')
  const [gridSize, setGridSize] = useState<GridSizeOption>(30)
  const [braidPercent, setBraidPercent] = useState<number>(25)
  const [weighted, setWeighted] = useState<boolean>(true)
  const [speed, setSpeed] = useState<number>(60)
  const [animateGeneration, setAnimateGeneration] = useState<boolean>(false)
  const [phase, setPhase] = useState<AppPhase>('idle')
  const [renderTick, setRenderTick] = useState<number>(0)

  const [initialGrid] = useState<Cell[][]>(() =>
    generateMaze({ rows: 30, cols: 30, braidFactor: 0.25, weighted: true }).grid,
  )
  const [displayGrid, setDisplayGrid] = useState<Cell[][]>(() => initialGrid)
  const [dfsResult, setDfsResult] = useState<SolverResult | null>(null)
  const [dijkstraResult, setDijkstraResult] = useState<SolverResult | null>(null)
  const [liveStats, setLiveStats] = useState<LiveStats>({
    dfsVisitedLive: 0,
    dijkstraVisitedLive: 0,
    dfsDone: false,
    dijkstraDone: false,
  })

  const dfsStatesRef = useRef<Uint8Array>(new Uint8Array(30 * 30))
  const dijkstraStatesRef = useRef<Uint8Array>(new Uint8Array(30 * 30))
  const activeGenHeadRef = useRef<GridCoord | null>(null)

  const genStepsRef = useRef<GenerationStep[]>([])
  const genStepIndexRef = useRef<number>(0)
  const animatedGridRef = useRef<Cell[][]>(initialGrid)
  const finalGridRef = useRef<Cell[][]>(initialGrid)

  const dfsResultRef = useRef<SolverResult | null>(null)
  const dijkstraResultRef = useRef<SolverResult | null>(null)
  const dfsStepIndexRef = useRef<number>(0)
  const dijkstraStepIndexRef = useRef<number>(0)
  const dfsVisitedSetRef = useRef<Uint8Array>(new Uint8Array(30 * 30))
  const dijkstraVisitedSetRef = useRef<Uint8Array>(new Uint8Array(30 * 30))
  const dfsVisitedCountRef = useRef<number>(0)
  const dijkstraVisitedCountRef = useRef<number>(0)

  const rafIdRef = useRef<number | null>(null)
  const accumulatorRef = useRef<number>(0)
  const speedRef = useRef<number>(speed)
  const pausedFromRef = useRef<'generating' | 'racing' | null>(null)

  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  const stopAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
  }, [])

  const resetSolverVisuals = useCallback((size: number) => {
    const total = size * size
    dfsStatesRef.current = new Uint8Array(total)
    dijkstraStatesRef.current = new Uint8Array(total)
    dfsVisitedSetRef.current = new Uint8Array(total)
    dijkstraVisitedSetRef.current = new Uint8Array(total)
    dfsVisitedCountRef.current = 0
    dijkstraVisitedCountRef.current = 0
    dfsStepIndexRef.current = 0
    dijkstraStepIndexRef.current = 0
    dfsResultRef.current = null
    dijkstraResultRef.current = null
    setDfsResult(null)
    setDijkstraResult(null)
    setLiveStats({
      dfsVisitedLive: 0,
      dijkstraVisitedLive: 0,
      dfsDone: false,
      dijkstraDone: false,
    })
    setRenderTick((t) => t + 1)
  }, [])

  const computeStepsPerTick = useCallback((rows: number, cols: number): number => {
    const currentSpeed = speedRef.current
    const cellScale = Math.max(1, (rows * cols) / 900)
    if (currentSpeed <= 15) {
      return (currentSpeed / 15) * 0.8 + 0.15
    }
    return Math.pow(currentSpeed / 14, 2.05) * cellScale
  }, [])

  const runGenerationLoop = useCallback(() => {
    const stepFrame = () => {
      const steps = genStepsRef.current
      const grid = animatedGridRef.current
      const rows = grid.length
      const cols = rows > 0 ? grid[0].length : 0

      accumulatorRef.current += computeStepsPerTick(rows, cols)
      const stepsToRun = Math.floor(accumulatorRef.current)
      accumulatorRef.current -= stepsToRun

      if (stepsToRun > 0) {
        const limit = Math.min(steps.length, genStepIndexRef.current + stepsToRun)
        for (let i = genStepIndexRef.current; i < limit; i++) {
          const step = steps[i]
          activeGenHeadRef.current = step.next ?? step.current
          if ((step.type === 'carve' || step.type === 'braid') && step.next && step.direction) {
            grid[step.current.row][step.current.col].walls[step.direction] = false
            grid[step.next.row][step.next.col].walls[OPPOSITE_DIRECTION[step.direction]] = false
          }
        }
        genStepIndexRef.current = limit
        setRenderTick((t) => t + 1)
      }

      if (genStepIndexRef.current >= steps.length) {
        activeGenHeadRef.current = null
        setDisplayGrid(finalGridRef.current)
        setPhase('idle')
        pausedFromRef.current = null
        rafIdRef.current = null
        setRenderTick((t) => t + 1)
        return
      }

      rafIdRef.current = requestAnimationFrame(stepFrame)
    }

    stopAnimationLoop()
    accumulatorRef.current = 0
    rafIdRef.current = requestAnimationFrame(stepFrame)
  }, [computeStepsPerTick, stopAnimationLoop])

  const runRaceLoop = useCallback(() => {
    const stepFrame = () => {
      const dfsRes = dfsResultRef.current
      const dijRes = dijkstraResultRef.current
      if (!dfsRes || !dijRes) {
        rafIdRef.current = null
        return
      }

      const grid = finalGridRef.current
      const rows = grid.length
      const cols = rows > 0 ? grid[0].length : 0

      accumulatorRef.current += computeStepsPerTick(rows, cols)
      const stepsToRun = Math.floor(accumulatorRef.current)
      accumulatorRef.current -= stepsToRun

      let updated = false

      if (stepsToRun > 0) {
        const dfsLimit = Math.min(dfsRes.steps.length, dfsStepIndexRef.current + stepsToRun)
        for (let i = dfsStepIndexRef.current; i < dfsLimit; i++) {
          const step: SolverStep = dfsRes.steps[i]
          const idx = step.row * cols + step.col
          dfsStatesRef.current[idx] = mapSolverState(step.state)
          if (
            (step.state === 'visiting' || step.state === 'visited') &&
            dfsVisitedSetRef.current[idx] === 0
          ) {
            dfsVisitedSetRef.current[idx] = 1
            dfsVisitedCountRef.current++
          }
          updated = true
        }
        dfsStepIndexRef.current = dfsLimit

        const dijLimit = Math.min(dijRes.steps.length, dijkstraStepIndexRef.current + stepsToRun)
        for (let i = dijkstraStepIndexRef.current; i < dijLimit; i++) {
          const step: SolverStep = dijRes.steps[i]
          const idx = step.row * cols + step.col
          dijkstraStatesRef.current[idx] = mapSolverState(step.state)
          if (step.state === 'visited' && dijkstraVisitedSetRef.current[idx] === 0) {
            dijkstraVisitedSetRef.current[idx] = 1
            dijkstraVisitedCountRef.current++
          }
          updated = true
        }
        dijkstraStepIndexRef.current = dijLimit
      }

      const dfsFinished = dfsStepIndexRef.current >= dfsRes.steps.length
      const dijFinished = dijkstraStepIndexRef.current >= dijRes.steps.length

      if (dfsFinished) {
        clearFrontierStates(dfsStatesRef.current)
      }
      if (dijFinished) {
        clearFrontierStates(dijkstraStatesRef.current)
      }

      if (updated) {
        setLiveStats({
          dfsVisitedLive: dfsFinished ? dfsRes.metrics.nodesVisited : dfsVisitedCountRef.current,
          dijkstraVisitedLive: dijFinished
            ? dijRes.metrics.nodesVisited
            : dijkstraVisitedCountRef.current,
          dfsDone: dfsFinished,
          dijkstraDone: dijFinished,
        })
        setRenderTick((t) => t + 1)
      }

      if (dfsFinished && dijFinished) {
        setPhase('finished')
        pausedFromRef.current = null
        rafIdRef.current = null
        return
      }

      rafIdRef.current = requestAnimationFrame(stepFrame)
    }

    stopAnimationLoop()
    accumulatorRef.current = 0
    rafIdRef.current = requestAnimationFrame(stepFrame)
  }, [computeStepsPerTick, stopAnimationLoop])

  const handleGenerateMaze = useCallback(
    (
      targetSize: GridSizeOption = gridSize,
      targetBraid: number = braidPercent,
      targetWeighted: boolean = weighted,
      shouldAnimate: boolean = animateGeneration,
    ) => {
      stopAnimationLoop()
      pausedFromRef.current = null
      activeGenHeadRef.current = null
      resetSolverVisuals(targetSize)

      const { grid, steps } = generateMaze({
        rows: targetSize,
        cols: targetSize,
        braidFactor: targetBraid / 100,
        weighted: targetWeighted,
      })

      finalGridRef.current = grid

      if (shouldAnimate) {
        const walled = createWalledGridFromWeights(grid)
        animatedGridRef.current = walled
        genStepsRef.current = steps
        genStepIndexRef.current = 0
        setDisplayGrid(walled)
        setPhase('generating')
        runGenerationLoop()
      } else {
        animatedGridRef.current = grid
        genStepsRef.current = []
        genStepIndexRef.current = 0
        setDisplayGrid(grid)
        setPhase('idle')
        setRenderTick((t) => t + 1)
      }
    },
    [
      animateGeneration,
      braidPercent,
      gridSize,
      resetSolverVisuals,
      runGenerationLoop,
      stopAnimationLoop,
      weighted,
    ],
  )

  useEffect(() => {
    return () => {
      stopAnimationLoop()
    }
  }, [stopAnimationLoop])

  const handleGridSizeChange = (newSize: GridSizeOption) => {
    setGridSize(newSize)
    handleGenerateMaze(newSize, braidPercent, weighted, false)
  }

  const handleBraidChange = (newBraid: number) => {
    setBraidPercent(newBraid)
    handleGenerateMaze(gridSize, newBraid, weighted, false)
  }

  const handleWeightedToggle = () => {
    const nextWeighted = !weighted
    setWeighted(nextWeighted)
    handleGenerateMaze(gridSize, braidPercent, nextWeighted, false)
  }

  const handleRunRace = () => {
    if (activeTab !== 'race') {
      setActiveTab('race')
    }
    stopAnimationLoop()
    if (phase === 'generating') {
      activeGenHeadRef.current = null
      setDisplayGrid(finalGridRef.current)
    }
    resetSolverVisuals(gridSize)

    const grid = finalGridRef.current
    const dfs = solveDFS(grid)
    const dijkstra = solveDijkstra(grid)

    dfsResultRef.current = dfs
    dijkstraResultRef.current = dijkstra
    setDfsResult(dfs)
    setDijkstraResult(dijkstra)
    setPhase('racing')
    runRaceLoop()
  }

  const handlePauseResume = () => {
    if (phase === 'generating' || phase === 'racing') {
      pausedFromRef.current = phase
      stopAnimationLoop()
      setPhase('paused')
    } else if (phase === 'paused') {
      const resumeTarget = pausedFromRef.current
      pausedFromRef.current = null
      if (resumeTarget === 'generating') {
        setPhase('generating')
        runGenerationLoop()
      } else if (resumeTarget === 'racing') {
        setPhase('racing')
        runRaceLoop()
      }
    }
  }

  const handleReset = () => {
    stopAnimationLoop()
    pausedFromRef.current = null
    activeGenHeadRef.current = null
    setDisplayGrid(finalGridRef.current)
    resetSolverVisuals(gridSize)
    setPhase('idle')
  }

  const timeDelta =
    dfsResult && dijkstraResult
      ? dijkstraResult.metrics.executionTimeMs - dfsResult.metrics.executionTimeMs
      : null

  const visitedDelta =
    liveStats.dfsDone && liveStats.dijkstraDone && dfsResult && dijkstraResult
      ? dijkstraResult.metrics.nodesVisited - dfsResult.metrics.nodesVisited
      : null

  const stepsDelta =
    liveStats.dfsDone && liveStats.dijkstraDone && dfsResult && dijkstraResult
      ? dijkstraResult.metrics.pathLength - dfsResult.metrics.pathLength
      : null

  const costDelta =
    liveStats.dfsDone && liveStats.dijkstraDone && dfsResult && dijkstraResult
      ? dijkstraResult.metrics.totalCost - dfsResult.metrics.totalCost
      : null

  const phaseLabel = (() => {
    switch (phase) {
      case 'idle':
        return 'Ready'
      case 'generating':
        return 'Carving maze'
      case 'racing':
        return 'Running'
      case 'paused':
        return 'Paused'
      case 'finished':
        return 'Complete'
    }
  })()

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAFA] font-sans text-[#18181B] lg:h-screen lg:overflow-hidden">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[#E4E4E7] bg-white px-4">
        <div className="flex h-full items-center gap-6">
          <div className="text-sm font-semibold text-[#18181B]">
            Maze Pathfinding Benchmark
          </div>

          <nav className="flex h-full items-stretch gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('race')}
              className={`flex items-center border-b-2 px-3 text-xs font-medium transition ${
                activeTab === 'race'
                  ? 'border-[#2563EB] text-[#18181B]'
                  : 'border-transparent text-[#71717A] hover:text-[#18181B]'
              }`}
            >
              Visualizer
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dp')}
              className={`flex items-center border-b-2 px-3 text-xs font-medium transition ${
                activeTab === 'dp'
                  ? 'border-[#2563EB] text-[#18181B]'
                  : 'border-transparent text-[#71717A] hover:text-[#18181B]'
              }`}
            >
              Dynamic Programming
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('benchmark')}
              className={`flex items-center border-b-2 px-3 text-xs font-medium transition ${
                activeTab === 'benchmark'
                  ? 'border-[#2563EB] text-[#18181B]'
                  : 'border-transparent text-[#71717A] hover:text-[#18181B]'
              }`}
            >
              Empirical analysis
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <span className="mr-2 hidden text-xs text-[#71717A] xl:inline">
            Status: <span className="font-medium text-[#18181B]">{phaseLabel}</span>
          </span>

          <button
            type="button"
            onClick={() => handleGenerateMaze()}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#18181B] transition hover:border-[#2563EB]"
          >
            <Shuffle className="h-3.5 w-3.5 text-[#71717A]" />
            Generate
          </button>

          <button
            type="button"
            onClick={handleRunRace}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-[#2563EB] bg-[#2563EB] px-3 text-xs font-medium text-white transition hover:bg-[#1D4ED8]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run
          </button>

          <button
            type="button"
            onClick={handlePauseResume}
            disabled={phase !== 'generating' && phase !== 'racing' && phase !== 'paused'}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#18181B] transition hover:border-[#2563EB] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {phase === 'paused' ? (
              <>
                <Play className="h-3.5 w-3.5 text-[#2563EB]" />
                Resume
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-[#71717A]" />
                Pause
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-[#E4E4E7] bg-white px-2.5 text-xs font-medium text-[#71717A] transition hover:border-[#E4E4E7] hover:text-[#18181B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
      </header>

      {activeTab === 'race' ? (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <aside className="flex w-full shrink-0 flex-col gap-4 border-b border-[#E4E4E7] bg-white p-4 lg:w-[280px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
            <div className="border-b border-[#E4E4E7] pb-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#18181B]">Grid dimensions</span>
                <span className="font-mono text-xs tabular-nums text-[#71717A]">
                  {gridSize}×{gridSize} ({(gridSize * gridSize).toLocaleString()})
                </span>
              </div>
              <div className="grid grid-cols-4 overflow-hidden rounded border border-[#E4E4E7] bg-[#FAFAFA]">
                {GRID_SIZES.map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => handleGridSizeChange(size)}
                    className={`border-r border-[#E4E4E7] py-1.5 font-mono text-xs font-medium tabular-nums last:border-r-0 transition ${
                      gridSize === size
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#71717A] hover:bg-white hover:text-[#18181B]'
                    }`}
                  >
                    {size}×{size}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-b border-[#E4E4E7] pb-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#18181B]">Braid factor</span>
                <span className="font-mono text-xs font-medium tabular-nums text-[#2563EB]">
                  {braidPercent}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={braidPercent}
                onChange={(e) => handleBraidChange(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[#2563EB]"
              />
              <div className="mt-1.5 flex justify-between text-[11px] text-[#71717A]">
                <span>0% (perfect tree)</span>
                <span>30% (loops)</span>
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4">
              <div>
                <div className="text-xs font-medium text-[#18181B]">Weighted terrain</div>
                <div className="mt-0.5 text-[11px] text-[#71717A]">
                  25% cells with cost <span className="font-mono tabular-nums">5</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleWeightedToggle}
                className={`h-7 w-14 rounded border text-xs font-medium transition ${
                  weighted
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[#E4E4E7] bg-[#FAFAFA] text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                {weighted ? 'On' : 'Off'}
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4">
              <div>
                <div className="text-xs font-medium text-[#18181B]">Maze carving</div>
                <div className="mt-0.5 text-[11px] text-[#71717A]">
                  Generation playback
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAnimateGeneration((v) => !v)}
                className={`h-7 w-20 rounded border text-xs font-medium transition ${
                  animateGeneration
                    ? 'border-[#2563EB] bg-[#2563EB] text-white'
                    : 'border-[#E4E4E7] bg-[#FAFAFA] text-[#71717A] hover:text-[#18181B]'
                }`}
              >
                {animateGeneration ? 'Animated' : 'Instant'}
              </button>
            </div>

            <div className="border-b border-[#E4E4E7] pb-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#18181B]">Playback speed</span>
                <span className="font-mono text-xs font-medium tabular-nums text-[#2563EB]">
                  {speed}%
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={100}
                step={1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer accent-[#2563EB]"
              />
            </div>

            <div>
              <div className="mb-2 text-xs font-medium text-[#18181B]">Cell key</div>
              <div className="grid grid-cols-2 gap-y-1.5 text-[11px] text-[#71717A]">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#059669] bg-[#059669]" />
                  Start (0, 0)
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#E11D48] bg-[#E11D48]" />
                  Target
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#F59E0B] bg-[#FEF3C7]" />
                  Weight 5
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#60A5FA] bg-[#93C5FD]" />
                  Frontier
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#CBD5E1] bg-[#E2E8F0]" />
                  Visited
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#FECDD3] bg-[#FFE4E6]" />
                  Backtracked
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 border border-[#2563EB] bg-[#2563EB]" />
                  Final path
                </span>
              </div>
            </div>
          </aside>

          <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#FAFAFA]">
            <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#E4E4E7] md:grid-cols-2 md:divide-x md:divide-y-0">
              <div className="flex min-h-0 flex-col bg-[#FAFAFA]">
                <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#E4E4E7] bg-white px-4">
                  <span className="text-xs font-semibold text-[#18181B]">
                    Backtracking (DFS)
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
                    O(V + E)
                  </span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center p-3">
                  <MazeCanvas
                    grid={displayGrid}
                    cellStates={dfsStatesRef.current}
                    path={dfsResult?.path ?? []}
                    showPathLine={liveStats.dfsDone}
                    activeGenHead={activeGenHeadRef.current}
                    renderTick={renderTick}
                  />
                </div>
              </div>

              <div className="flex min-h-0 flex-col bg-[#FAFAFA]">
                <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#E4E4E7] bg-white px-4">
                  <span className="text-xs font-semibold text-[#18181B]">
                    Dijkstra&apos;s Algorithm
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-[#71717A]">
                    O((V + E) log V)
                  </span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center p-3">
                  <MazeCanvas
                    grid={displayGrid}
                    cellStates={dijkstraStatesRef.current}
                    path={dijkstraResult?.path ?? []}
                    showPathLine={liveStats.dijkstraDone}
                    activeGenHead={activeGenHeadRef.current}
                    renderTick={renderTick}
                  />
                </div>
              </div>
            </div>

            <footer className="shrink-0 border-t border-[#E4E4E7] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-[#71717A]">
                  <tr>
                    <th className="px-4 py-1.5 font-medium">Metric</th>
                    <th className="px-4 py-1.5 font-medium">Backtracking (DFS)</th>
                    <th className="px-4 py-1.5 font-medium">Dijkstra&apos;s Algorithm</th>
                    <th className="px-4 py-1.5 font-medium">Delta (Dijkstra − DFS)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7] text-[#18181B]">
                  <tr>
                    <td className="px-4 py-1.5 text-[#71717A]">Execution time (ms)</td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {dfsResult ? `${dfsResult.metrics.executionTimeMs.toFixed(3)} ms` : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {dijkstraResult
                        ? `${dijkstraResult.metrics.executionTimeMs.toFixed(3)} ms`
                        : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#71717A]">
                      {timeDelta !== null
                        ? `${timeDelta >= 0 ? '+' : ''}${timeDelta.toFixed(3)} ms`
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-1.5 text-[#71717A]">Nodes explored</td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {dfsResult ? liveStats.dfsVisitedLive.toLocaleString() : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {dijkstraResult ? liveStats.dijkstraVisitedLive.toLocaleString() : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#71717A]">
                      {visitedDelta !== null
                        ? `${visitedDelta >= 0 ? '+' : ''}${visitedDelta.toLocaleString()}`
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-1.5 text-[#71717A]">Path steps</td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {liveStats.dfsDone && dfsResult
                        ? dfsResult.metrics.pathLength.toLocaleString()
                        : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {liveStats.dijkstraDone && dijkstraResult
                        ? dijkstraResult.metrics.pathLength.toLocaleString()
                        : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#71717A]">
                      {stepsDelta !== null
                        ? `${stepsDelta >= 0 ? '+' : ''}${stepsDelta.toLocaleString()}`
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-1.5 text-[#71717A]">Total path cost</td>
                    <td className="px-4 py-1.5 font-mono tabular-nums">
                      {liveStats.dfsDone && dfsResult
                        ? dfsResult.metrics.totalCost.toLocaleString()
                        : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono font-medium tabular-nums text-[#2563EB]">
                      {liveStats.dijkstraDone && dijkstraResult
                        ? dijkstraResult.metrics.totalCost.toLocaleString()
                        : '—'}
                    </td>
                    <td className="px-4 py-1.5 font-mono font-medium tabular-nums text-[#2563EB]">
                      {costDelta !== null
                        ? `${costDelta >= 0 ? '+' : ''}${costDelta.toLocaleString()}`
                        : '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-1.5 text-[#71717A]">Complexity (Time / Space)</td>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#71717A]">
                      O(V + E) / O(V)
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#71717A]">
                      O((V + E) log V) / O(V)
                    </td>
                    <td className="px-4 py-1.5 font-mono tabular-nums text-[#71717A]">—</td>
                  </tr>
                </tbody>
              </table>
            </footer>
          </main>
        </div>
      ) : activeTab === 'dp' ? (
        <DpSolverTab sharedGrid={finalGridRef.current} />
      ) : (
        <ComplexityBenchmark braidPercent={braidPercent} weighted={weighted} />
      )}
    </div>
  )
}

export default App
