import { elsewhere, user } from "./helpers";
import type { E2EUserKey } from "./seed-e2e";

/** Lo que lleva cada insignia. Las que no están, en cero. */
export type Progress = Record<string, number>;

/** Con los cuatro rangos, empezadas y sin tocar: 17 ganadas. */
export const MANY: Progress = {
  IMPARABLE: 27, LA_GRUA: 2_400_000, LUNES_SIN_EXCUSAS: 34, EL_PERSISTENTE: 182, GYM_RAT: 160, MARATONISTA: 9_120, EL_PIERNAS: 610, EL_ROPERO: 264, EL_CUMPLIDOR: 31,
  LOS_TUBOS: 224, PECHO_CALIENTE: 144, BUENA_PERCHA: 60, REPERTORIO: 22, TODOTERRENO: 4, DE_LA_CASA: 2, VITRINA_LLENA: 4, FOTO_O_NO_PASO: 80,
  EL_APLAUDIDO: 9, LA_HINCHADA: 6, CORRE_FORREST: 2,
};
export const FEW: Progress = { EL_PERSISTENTE: 14, TODOTERRENO: 3, MARATONISTA: 540, GYM_RAT: 6, LUNES_SIN_EXCUSAS: 1 };

/** Reemplaza las insignias guardadas de una persona. */
export async function setBadges(key: E2EUserKey, progress: Progress) {
  const { id } = user(key);
  await elsewhere("DELETE FROM UserBadge WHERE userId = ?", [id]);
  await elsewhere("INSERT INTO UserBadge (userId, badgeId, level, progress, updatedAt) SELECT ?, id, 0, 0, NOW(3) FROM Badge", [id]);
  for (const [code, n] of Object.entries(progress)) {
    await elsewhere(
      "UPDATE UserBadge ub JOIN Badge b ON b.id = ub.badgeId SET ub.progress = ?, ub.achievedAt = NOW(3), ub.level = (SELECT COUNT(*) FROM BadgeLevel l WHERE l.badgeId = b.id AND l.threshold <= ?) WHERE ub.userId = ? AND b.code = ?",
      [String(n), String(n), id, code]
    );
  }
}
