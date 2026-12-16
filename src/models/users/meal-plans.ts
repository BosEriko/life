import { collection, deleteField, doc, documentId, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { readMeals, weekStart, type PlannedMeal } from "@/lib/meal-plan";

function weekDoc(uid: string, week: string) {
  return doc(getFirebaseDb(), "users", uid, "mealPlans", week);
}

export function watchMealWeeks(uid: string, first: string, last: string, onChange: (meals: PlannedMeal[]) => void, onError: (error: Error) => void) {
  const weeks = query(collection(getFirebaseDb(), "users", uid, "mealPlans"), where(documentId(), ">=", first), where(documentId(), "<=", last));
  return onSnapshot(weeks, (snapshot) => onChange(snapshot.docs.flatMap((week) => readMeals(week.data().meals))), onError);
}

export function savePlannedMeal(uid: string, { id, ...meal }: PlannedMeal, replaced: Pick<PlannedMeal, "id">[] = []) {
  return setDoc(weekDoc(uid, weekStart(meal.day)), { meals: { ...Object.fromEntries(replaced.map((old) => [old.id, deleteField()])), [id]: meal } }, { merge: true });
}

export function deletePlannedMeal(uid: string, meal: Pick<PlannedMeal, "id" | "day">) {
  return setDoc(weekDoc(uid, weekStart(meal.day)), { meals: { [meal.id]: deleteField() } }, { merge: true });
}
