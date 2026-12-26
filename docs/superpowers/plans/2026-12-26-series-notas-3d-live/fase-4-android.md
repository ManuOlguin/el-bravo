# Fase 4 — App Android con notificación viva: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una app Android que, mientras entrenás, muestra una notificación fija con el ejercicio, la serie, el progreso y el descanso en cuenta regresiva, también con el celular bloqueado.

**Architecture:** La app es la web dentro de Capacitor (Task 1 de W4). La pantalla en vivo calcula un estado chico y se lo pasa a un plugin Kotlin propio, que lo muestra con un servicio en primer plano. La cuenta regresiva la dibuja el sistema, así que no depende de que la página siga corriendo.

**Tech Stack:** Capacitor 9, Kotlin, `androidx.core` 1.17 o superior, Android Studio.

**Spec:** `docs/superpowers/specs/2026-12-26-series-notas-3d-live-design.md` (Fase 4). **Base:** `docs/superpowers/plans/2026-10-31-el-bravo-v2/W4-app-movil.md`, Task 1.

## Global Constraints

- Sin Firebase: la notificación es local. Push nativo y widget quedan en W4, Tasks 2 a 5.
- Android mínimo: 8 (API 26), el mínimo de [Capacitor 9](https://capacitorjs.com/docs/android). El formato destacado se ve desde Android 16; antes, notificación fija común.
- Requisitos de [Live Update](https://developer.android.com/develop/ui/views/notifications/live-update): `ongoing`, `contentTitle`, sin vistas propias, sin `setColorized`, canal que no sea de importancia mínima, permiso `POST_PROMOTED_NOTIFICATIONS`. El fabricante puede sumar condiciones: en Samsung hay que comprobarlo.
- La web común no descarga código de Capacitor.
- Nunca commitear el keystore ni sus claves.
- iPhone: afuera.

## Qué hace falta del dueño, antes de empezar

1. Instalar Android Studio 2026.1.4 o posterior y, desde ahí, el SDK más nuevo. Trae su propio Java.
2. Node 24 o superior para la carpeta `mobile/` (lo pide Capacitor 9). La web sigue con el Node actual.
3. Un celular Android para probar, con depuración USB.
4. Crear la clave de firma y guardarla: si se pierde, hay que desinstalar la app para actualizarla.

---

### Task 1: Estado de la notificación

**Files:** Create `src/features/native/workout-status.ts` (+ `.test.ts`)

**Interfaces:** Produces:

```ts
export type WorkoutStatus = {
  routineName: string;
  exerciseName: string | null; // null = todas las series hechas
  setText: string;             // "Serie 2 de 4 · 80 kg × 8"
  done: number;
  total: number;
  startedAtMs: number;
  restEndsAtMs: number | null;
  path: string;                // a dónde ir al tocarla
};
export function workoutStatus(draft: WorkoutDraft, timer: { startMs: number; totalS: number } | null, nowMs: number, path: string): WorkoutStatus | null;
```

- [ ] **Step 1: Tests que fallan** (con `draftFromRoutine` y una rutina de dos ejercicios, como en `state.test.ts`):

```ts
it("muestra la primera serie sin tildar, con su peso y reps", () => {
  expect(workoutStatus(draft, null, 0, "/routines/r/live")).toMatchObject({ exerciseName: "Press de Banca", setText: "Serie 1 de 2 · 80 kg × 8", done: 0, total: 3, restEndsAtMs: null });
});
it("en descanso manda la hora de fin; un descanso vencido no", () => {
  expect(workoutStatus(draft, { startMs: 1000, totalS: 90 }, 2000, "/x")!.restEndsAtMs).toBe(91_000);
  expect(workoutStatus(draft, { startMs: 1000, totalS: 90 }, 95_000, "/x")!.restEndsAtMs).toBeNull();
});
it("todo tildado: sin ejercicio pendiente; sin series o fuera de vivo: null", () => {
  expect(workoutStatus(allDone, null, 0, "/x")).toMatchObject({ exerciseName: null, setText: "Terminaste todas las series", done: 3 });
  expect(workoutStatus({ ...draft, exercises: [] }, null, 0, "/x")).toBeNull();
  expect(workoutStatus({ ...draft, mode: "log" }, null, 0, "/x")).toBeNull();
});
```

- [ ] **Step 2: Implementar:**

```ts
import { formatKg, formatSeconds } from "@/src/features/workout/format";
import { draftSummary, type SetDraft, type WorkoutDraft } from "@/src/features/workout/state";

const amount = (s: SetDraft) => (s.durationSeconds !== null && s.reps === null ? formatSeconds(s.durationSeconds) : s.reps !== null ? `${s.reps}` : null);
function describe(s: SetDraft, index: number, count: number): string {
  const n = amount(s);
  const kg = s.weightKg ? `${formatKg(s.weightKg)} kg` : null;
  const value = kg && n ? `${kg} × ${n}` : (kg ?? (n && s.reps !== null ? `${n} reps` : n));
  return `Serie ${index + 1} de ${count}${value ? ` · ${value}` : ""}`;
}

export function workoutStatus(draft: WorkoutDraft, timer: { startMs: number; totalS: number } | null, nowMs: number, path: string): WorkoutStatus | null {
  const { setsDone: done, setsTotal: total } = draftSummary(draft);
  if (draft.mode !== "live" || draft.startedAtMs === null || total === 0) return null;
  const ex = draft.exercises.find((e) => e.sets.some((s) => !s.completed));
  const i = ex ? ex.sets.findIndex((s) => !s.completed) : -1;
  const end = timer ? timer.startMs + timer.totalS * 1000 : null;
  return {
    routineName: draft.routineName,
    exerciseName: ex?.exercise.name ?? null,
    setText: ex ? describe(ex.sets[i], i, ex.sets.length) : "Terminaste todas las series",
    done, total, startedAtMs: draft.startedAtMs,
    restEndsAtMs: end !== null && end > nowMs ? end : null,
    path,
  };
}
```

- [ ] **Step 3:** tests en verde. Commit: `feat(native): workout status for the ongoing notification`.

---

### Task 2: App Android

- [ ] **Step 1:** hacer la Task 1 de W4 con estos cambios: Capacitor 9; `npm i @capacitor/core @capacitor/android @capacitor/app` y `npm i -D @capacitor/cli typescript` dentro de `mobile/` (sin push ni preferences); `server.url` = `https://elbravo.vercel.app`; `backgroundColor` = el fondo del Manu Tema de `app/globals.css`. `mobile/` queda fuera del `tsconfig`, de ESLint y del build de la web.
- [ ] **Step 2:** `server.allowNavigation` solo con el dominio propio: un link externo se abre en el navegador.
- [ ] **Step 3: Verificar en el emulador:** iniciar sesión con un usuario de prueba en un build que apunte a `http://10.0.2.2:3000`, cerrar y reabrir: sigue la sesión. Subir una foto desde la galería. Botón atrás.
- [ ] **Step 4:** commit: `feat(mobile): Capacitor Android shell`.

---

### Task 3: Plugin y servicio en Kotlin

**Files:** en `mobile/android/app/src/main/java/app/elbravo/mobile/`: Create `workout/WorkoutLivePlugin.kt`, `workout/WorkoutLiveService.kt` · Modify `MainActivity`, `AndroidManifest.xml`, `app/build.gradle`

**Interfaces:** Produces: plugin `WorkoutLive` con `update(WorkoutStatus)`, `stop()` y `requestPermission(): { granted: boolean }`.

- [ ] **Step 1: Manifest:**

```xml
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.POST_PROMOTED_NOTIFICATIONS" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
<uses-permission android:name="android.permission.WAKE_LOCK" />
<!-- dentro de <application> -->
<service android:name=".workout.WorkoutLiveService" android:exported="false" android:foregroundServiceType="specialUse">
  <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Muestra el entrenamiento en curso y avisa cuando termina el descanso" />
</service>
```
[`specialUse`](https://developer.android.com/develop/background-work/services/fgs/service-types) se revisa al publicar en Play Store; acá se reparte por APK.

- [ ] **Step 2: Dependencia:** `implementation "androidx.core:core-ktx:1.17.0"` o la estable posterior con más de dos semanas.

- [ ] **Step 3: `WorkoutLiveService.kt`:**

```kotlin
package app.elbravo.mobile.workout

import android.app.*
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.*
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import app.elbravo.mobile.MainActivity
import app.elbravo.mobile.R

data class WorkoutStatus(
    val routineName: String, val exerciseName: String?, val setText: String,
    val done: Int, val total: Int, val startedAtMs: Long, val restEndsAtMs: Long?, val path: String,
)

/** Notificación fija del entrenamiento. La cuenta regresiva la dibuja Android: avanza aunque la web esté congelada. */
class WorkoutLiveService : Service() {
    companion object {
        const val CHANNEL_LIVE = "workout-live"
        const val CHANNEL_REST = "workout-rest"
        const val ID_LIVE = 1001
        const val ID_REST = 1002
        /** Un entrenamiento olvidado no deja la notificación para siempre. */
        const val MAX_MS = 4 * 60 * 60 * 1000L
        const val EXTRA_PATH = "path"
        @Volatile var status: WorkoutStatus? = null
    }

    private val handler = Handler(Looper.getMainLooper())
    private var wakeLock: PowerManager.WakeLock? = null
    private val restEnded = Runnable { onRestEnded() }
    private val expire = Runnable { stopSelf() }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL_LIVE, "Entrenamiento en curso", NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(CHANNEL_REST, "Fin del descanso", NotificationManager.IMPORTANCE_HIGH))
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val s = status ?: run { stopSelf(); return START_NOT_STICKY }
        val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE else 0
        ServiceCompat.startForeground(this, ID_LIVE, build(s), type)
        handler.removeCallbacksAndMessages(null)
        releaseWakeLock()
        handler.postDelayed(expire, MAX_MS)
        s.restEndsAtMs?.let { end ->
            val left = end - System.currentTimeMillis()
            if (left > 0) {
                // Sin esto, con la pantalla apagada el aviso del fin del descanso puede llegar tarde.
                wakeLock = getSystemService(PowerManager::class.java)
                    .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "elbravo:rest").apply { acquire(left + 5_000) }
                handler.postDelayed(restEnded, left)
            }
        }
        return START_NOT_STICKY
    }

    private fun onRestEnded() {
        val s = status ?: return
        val next = s.copy(restEndsAtMs = null)
        status = next
        val nm = getSystemService(NotificationManager::class.java)
        nm.notify(ID_LIVE, build(next))
        nm.notify(ID_REST, NotificationCompat.Builder(this, CHANNEL_REST)
            .setSmallIcon(R.drawable.ic_stat_notification)
            .setContentTitle("¡A la próxima serie!")
            .setContentText(listOfNotNull(next.exerciseName, next.setText).joinToString(" · "))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setContentIntent(open(next.path)).setAutoCancel(true).setTimeoutAfter(60_000).build())
        releaseWakeLock()
    }

    private fun build(s: WorkoutStatus): Notification {
        val resting = s.restEndsAtMs != null
        return NotificationCompat.Builder(this, CHANNEL_LIVE)
            .setSmallIcon(R.drawable.ic_stat_notification)
            .setContentTitle(if (resting) "Descanso" else s.exerciseName ?: s.routineName)
            .setContentText(if (resting) "Sigue: ${listOfNotNull(s.exerciseName, s.setText).joinToString(" · ")}" else s.setText)
            .setSubText("${s.done}/${s.total} series")
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setShowWhen(true).setUsesChronometer(true)
            .setWhen(s.restEndsAtMs ?: s.startedAtMs).setChronometerCountDown(resting)
            .setStyle(NotificationCompat.ProgressStyle()
                .addProgressSegment(NotificationCompat.ProgressStyle.Segment(s.total.coerceAtLeast(1)))
                .setProgress(s.done))
            .setRequestPromotedOngoing(true)
            .setContentIntent(open(s.path)).build()
    }

    private fun open(path: String): PendingIntent = PendingIntent.getActivity(
        this, 0,
        Intent(this, MainActivity::class.java).putExtra(EXTRA_PATH, path).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    private fun releaseWakeLock() { wakeLock?.let { if (it.isHeld) it.release() }; wakeLock = null }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        releaseWakeLock()
        status = null
        super.onDestroy()
    }
}
```

- [ ] **Step 4: `WorkoutLivePlugin.kt`:**

```kotlin
package app.elbravo.mobile.workout

import android.Manifest
import android.content.Intent
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.*
import com.getcapacitor.annotation.*

@CapacitorPlugin(name = "WorkoutLive", permissions = [Permission(alias = "notifications", strings = [Manifest.permission.POST_NOTIFICATIONS])])
class WorkoutLivePlugin : Plugin() {
    @PluginMethod
    fun update(call: PluginCall) {
        val path = call.getString("path") ?: "/home"
        if (!path.startsWith("/") || path.startsWith("//")) return call.reject("path inválido")
        WorkoutLiveService.status = WorkoutStatus(
            call.getString("routineName") ?: "Entrenamiento", call.getString("exerciseName"), call.getString("setText") ?: "",
            call.getInt("done") ?: 0, call.getInt("total") ?: 1,
            call.getLong("startedAtMs") ?: System.currentTimeMillis(), call.getLong("restEndsAtMs"), path,
        )
        try {
            ContextCompat.startForegroundService(context, Intent(context, WorkoutLiveService::class.java))
            call.resolve()
        } catch (e: IllegalStateException) {
            // Android no deja iniciar el servicio con la app en segundo plano: se reintenta en la próxima actualización.
            call.reject("no se pudo iniciar", e)
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        context.stopService(Intent(context, WorkoutLiveService::class.java))
        call.resolve()
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) call.resolve(JSObject().put("granted", true))
        else requestPermissionForAlias("notifications", call, "onPermission")
    }

    @PermissionCallback
    private fun onPermission(call: PluginCall) = call.resolve(JSObject().put("granted", getPermissionState("notifications") == PermissionState.GRANTED))
}
```

- [ ] **Step 5: `MainActivity`:** `registerPlugin(WorkoutLivePlugin::class.java)` **antes** de `super.onCreate` ([documentación](https://capacitorjs.com/docs/android/custom-code)). En `onNewIntent` y en el primer arranque, si viene `EXTRA_PATH` y empieza con un solo `/`, `bridge.webView.loadUrl(bridge.serverUrl + path)`, salvo que la página ya esté en esa ruta: recargar en medio del entrenamiento obligaría a tocar "Retomar". Ícono monocromo `res/drawable/ic_stat_notification.xml`.
- [ ] **Step 6:** `./gradlew assembleDebug` sin errores. Commit: `feat(mobile): ongoing workout notification service`.

---

### Task 4: Conectar la web

**Files:** Create `src/features/native/platform.ts`, `useWorkoutNotification.ts` · Modify `package.json` (`@capacitor/core`), `WorkoutEditor.tsx`, `LiveWorkoutScreen.tsx`

- [ ] **Step 1: `platform.ts`:**

```ts
type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string };
/** ¿Corre dentro de la app Android? Mira el global que inyecta Capacitor: la web común no carga su código. */
export function isAndroidApp(): boolean {
  if (typeof window === "undefined") return false;
  const c = (window as { Capacitor?: CapacitorGlobal }).Capacitor;
  return !!c?.isNativePlatform?.() && c.getPlatform?.() === "android";
}
```

- [ ] **Step 2: `useWorkoutNotification.ts`:**

```ts
"use client";
import { useEffect, useRef } from "react";
import { isAndroidApp } from "./platform";
import type { WorkoutStatus } from "./workout-status";

type WorkoutLivePlugin = { update(s: WorkoutStatus): Promise<void>; stop(): Promise<void>; requestPermission(): Promise<{ granted: boolean }> };
let plugin: Promise<WorkoutLivePlugin> | null = null;
// Envuelto en un objeto: el proxy de Capacitor responde a `then` y una promesa que lo resuelve directo queda colgada.
const load = () => (plugin ??= import("@capacitor/core").then(({ registerPlugin }) => {
  const p = registerPlugin<WorkoutLivePlugin>("WorkoutLive");
  return { update: (s) => p.update(s), stop: () => p.stop(), requestPermission: () => p.requestPermission() };
}));

/** Mantiene la notificación del entrenamiento al día (solo en la app Android). `null` = quitarla. */
export function useWorkoutNotification(status: WorkoutStatus | null) {
  const asked = useRef(false);
  const json = status ? JSON.stringify(status) : null; // solo se manda si algo cambió
  useEffect(() => {
    if (!isAndroidApp()) return;
    void (async () => {
      const p = await load();
      if (!json) return p.stop();
      if (!asked.current) {
        asked.current = true;
        if (!(await p.requestPermission()).granted) return;
      }
      await p.update(JSON.parse(json) as WorkoutStatus);
    })().catch(() => undefined); // sin notificación, el entrenamiento sigue igual
  }, [json]);
  useEffect(() => () => {
    if (isAndroidApp()) void load().then((p) => p.stop()).catch(() => undefined);
  }, []);
}
```

- [ ] **Step 3:** `WorkoutEditor` recibe `onRestChange?(timer: RestTimerState | null): void` y lo llama en un efecto cuando cambia `timer`. `LiveWorkoutScreen` guarda ese descanso y llama:

```ts
const path = `/routines/${routine.id}/live`;
const liveStatusForNotification = useMemo(
  () => (decided && !saved && !submitting ? workoutStatus(draft, rest, Date.now(), path) : null),
  [decided, saved, submitting, draft, rest, path],
);
useWorkoutNotification(liveStatusForNotification);
```
Si la regla `react-hooks/purity` marca `Date.now()`, usar el `now` de la pantalla redondeado al fin del descanso (`rest && now < fin ? now : fin`), para no recalcular cada segundo.
- [ ] **Step 4:** en la app Android no se ofrece ni se usa la notificación web del fin del descanso (`canAskRestNotifications` y `notifyRestEnd` devuelven temprano con `isAndroidApp()`): avisaría dos veces. El sonido dentro de la app queda.
- [ ] **Step 5:** test unitario de `isAndroidApp` (sin global, web, iOS, Android). `npm run build` y comprobar que `@capacitor/core` queda en un archivo aparte. Gates completos. Commit: `feat(native): keep the Android workout notification in sync`.

---

### Task 5: Prueba real y reparto

- [ ] **Step 1: En un celular real,** con la pantalla bloqueada en cada paso:
  1. empezar una rutina: aparece la notificación con el primer ejercicio;
  2. tildar una serie: "Descanso" con la cuenta regresiva corriendo;
  3. esperar bloqueado: suena "¡A la próxima serie!" con menos de 2 s de diferencia;
  4. tocarla: vuelve al entrenamiento sin perder nada;
  5. terminar, descartar y "Salir": la notificación desaparece;
  6. cerrar la app desde recientes con un descanso en curso: anotar qué pasa;
  7. 45 minutos de entrenamiento: anotar el gasto de batería.
- [ ] **Step 2:** en Android 16 o posterior, comprobar que se vea como Live Update (`canPostPromotedNotifications`). Si el fabricante no la destaca, queda como fija común: anotarlo en `docs/mobile.md`.
- [ ] **Step 3:** la web tiene que publicarse antes que el APK, porque la app carga la web de producción. **Pedir OK al dueño.**
- [ ] **Step 4:** `docs/mobile.md`: compilar, firmar (variables de entorno, keystore fuera del repo), instalar en Samsung (el "Bloqueador automático" frena los APK) y actualizar.
- [ ] **Step 5:** el dueño genera el keystore y el APK firmado, y lo prueba en dos celulares antes de repartirlo.
