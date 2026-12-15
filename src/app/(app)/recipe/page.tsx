"use client";

import { Card } from "antd";
import { EmptyState } from "@/components/empty-state";
import { PageHeading } from "@/components/page-heading";

export default function RecipePage() {
  return (
    <>
      <PageHeading title="Recipe" />
      <Card>
        <EmptyState title="Under maintenance" description="This page isn't ready yet. Check back soon." />
      </Card>
    </>
  );
}
