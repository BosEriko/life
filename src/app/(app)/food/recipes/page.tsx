"use client";

import { useState } from "react";
import { Segmented } from "antd";
import { PageHeading } from "@/components/page-heading";
import { RecipeList } from "@/components/recipe-list";

type View = "all" | "saved" | "history" | "own";

export default function RecipesPage() {
  const [view, setView] = useState<View>("all");
  return (
    <>
      <PageHeading title="Recipes" subtitle="Everything you saved, viewed or added." />
      <RecipeList view={view} extra={<Segmented<View> aria-label="Which recipes" value={view} onChange={setView} options={[{ value: "all", label: "All" }, { value: "saved", label: "Saved" }, { value: "history", label: "History" }, { value: "own", label: "Mine" }]} />} />
    </>
  );
}
