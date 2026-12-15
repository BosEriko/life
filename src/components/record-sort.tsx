"use client";

import { Flex, Select } from "antd";
import type { FinanceRecord } from "@/lib/finance";

export type RecordSort = "newest" | "oldest" | "highest" | "lowest";

const SORT_OPTIONS: { value: RecordSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "highest", label: "Highest amount" },
  { value: "lowest", label: "Lowest amount" },
];

export function sortRecords(records: FinanceRecord[], sort: RecordSort) {
  const newest = (a: FinanceRecord, b: FinanceRecord) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id);
  return [...records].sort((a, b) => {
    if (sort === "oldest") return a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id);
    if (sort === "highest") return b.amountMinor - a.amountMinor || newest(a, b);
    if (sort === "lowest") return a.amountMinor - b.amountMinor || newest(a, b);
    return newest(a, b);
  });
}

export function RecordSortSelect({ value, onChange }: { value: RecordSort; onChange: (sort: RecordSort) => void }) {
  return (
    <Flex justify="flex-end" style={{ marginBottom: 10 }}>
      <Select size="small" aria-label="Sort records" value={value} onChange={onChange} options={SORT_OPTIONS} style={{ width: 150 }} />
    </Flex>
  );
}
