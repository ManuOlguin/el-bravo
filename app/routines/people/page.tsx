import type { Metadata } from "next";
import { listPersonRoutines, listRoutinePeople } from "@/src/features/routines-share/people";
import { RoutinePeopleScreen } from "@/src/features/routines-share/RoutinePeopleScreen";
import { requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Rutinas de tu gente" };

export default async function RoutinePeoplePage() {
  const viewer = await requirePageUser();
  const { people, mineCount } = await listRoutinePeople(viewer.id);
  const first = people[0] ? await listPersonRoutines(viewer.id, people[0].id) : null;
  return <RoutinePeopleScreen people={people} mineCount={mineCount} first={first} />;
}
