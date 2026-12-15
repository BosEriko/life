import { deleteField, doc, onSnapshot, setDoc } from "firebase/firestore";
import { getFirebaseDb } from "@/lib/firebase";
import { readMeals, weekStart, type PlannedMeal } from "@/lib/meal-plan";

function weekDoc(uid: string, week: string) {
  return doc(getFirebaseDb(), "users", uid, "mealPlans", week);
}

export function watchMealWeek(uid: string, week: string, onChange: (meals: PlannedMeal[]) => void, onError: (error: Error) => void) {
  return onSnapshot(weekDoc(uid, week), (snapshot) => onChange(readMeals(snapshot.data()?.meals)), onError);
}

export function savePlannedMeal(uid: string, { id, ...meal }: PlannedMeal) {
  return setDoc(weekDoc(uid, weekStart(meal.day)), { meals: { [id]: meal } }, { merge: true });
}

export function deletePlannedMeal(uid: string, meal: Pick<PlannedMeal, "id" | "day">) {
  return setDoc(weekDoc(uid, weekStart(meal.day)), { meals: { [meal.id]: deleteField() } }, { merge: true });
}
