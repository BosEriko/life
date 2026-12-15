import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Timestamp,
} from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { habitCheckPayload, readHabitChecks } from "@/lib/habits";

export type HabitEntry = {
  date: string;
  bath: boolean | null;
  brushTeeth: boolean | null;
  steps: boolean | null;
  done: Record<string, boolean>;
  updatedAt: Timestamp | null;
};

function habitsCollection(uid: string) {
  return collection(getFirebaseDb(), "users", uid, "habits");
}

export function habitDocRef(uid: string, date: string) {
  return doc(habitsCollection(uid), date);
}

export async function saveHabits(uid: string, date: string, id: string, checked: boolean) {
  await setDoc(
    habitDocRef(uid, date),
    { date, ...habitCheckPayload(id, checked), updatedAt: serverTimestamp() },
    { merge: true },
  );
}

export function mapHabitDoc(
  snap: QueryDocumentSnapshot<DocumentData>,
): HabitEntry {
  const data = snap.data();
  return {
    date: data.date as string,
    bath: (data.bath as boolean | undefined) ?? null,
    brushTeeth: (data.brushTeeth as boolean | undefined) ?? null,
    steps: (data.steps as boolean | undefined) ?? null,
    done: readHabitChecks(data),
    updatedAt: (data.updatedAt as Timestamp | undefined) ?? null,
  };
}

export function watchHabits(
  uid: string,
  onChange: (entries: HabitEntry[]) => void,
  onError: (error: Error) => void,
  max: number | null = 30,
  sinceDate: string | null = null,
) {
  const constraints: QueryConstraint[] = [orderBy("date", "desc")];
  if (sinceDate != null) constraints.push(where("date", ">=", sinceDate));
  if (max != null) constraints.push(limit(max));
  const recent = query(habitsCollection(uid), ...constraints);
  return onSnapshot(
    recent,
    (snapshot) => {
      onChange(snapshot.docs.map(mapHabitDoc));
    },
    onError,
  );
}

export function watchHabitDoc(
  uid: string,
  date: string,
  onChange: (entry: HabitEntry | null) => void,
  onError: (error: Error) => void,
) {
  return onSnapshot(
    habitDocRef(uid, date),
    (snapshot) => {
      onChange(snapshot.exists() ? mapHabitDoc(snapshot) : null);
    },
    onError,
  );
}
