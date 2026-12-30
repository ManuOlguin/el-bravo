// Estadísticas personales (W2-4). `getUserStats` es la única fuente para home y /stats; los perfiles usan la misma cuenta sin las series.
export { getProfileStats, getUserStats, type ProfileStats } from "./getUserStats";
export {
  computeUserStats,
  computePersonalRecords,
  computeMuscleMinutes,
  DAYPARTS,
  type Daypart,
  type MuscleMinutes,
  isStatsRange,
  STATS_RANGES,
  type StatsRange,
  type StatsActivity,
  type StatsSet,
  type UserStats,
  type PersonalRecord,
} from "./compute";
export { getGoalHistory, getGoalState, goalForWeek, setWeeklyGoal, type GoalHistory, type GoalState } from "./goal";
