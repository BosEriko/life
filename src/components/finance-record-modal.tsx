"use client";

import { useEffect, useRef, useState } from "react";
import { App, Button, DatePicker, Flex, Form, Input, InputNumber, Segmented, Select, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { MoreOptions } from "@/components/more-options";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { useHealthData } from "@/components/health-data-provider";
import { useFinanceDay } from "@/components/use-day-records";
import { debtStatus, isDebtAccount, MINOR_UNITS, recordValidation, toMinor, type DebtAction, type FinanceRecord, sortAccounts, sortByLatestDebtRecord, type FinanceAccount } from "@/lib/finance";
import { addFinanceRecord, deleteFinanceRecord, editFinanceRecord } from "@/models/users/finance";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { AccountBadge } from "@/components/finance-category-icon";
import { CategorySelect } from "@/components/finance-category-select";
import { LabelMultiSelect } from "@/components/finance-label-select";
import { ArrowRightOutlined } from "@ant-design/icons";

const DEBT_ACTION_HINTS: Record<DebtAction, string> = {
  borrow: "They give you money that you'll pay back.",
  repay: "You pay back money you owe them.",
  lend: "You give them money that they'll pay back.",
  collect: "They pay back money they owe you.",
};

export function accountOption(account: FinanceAccount) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
      <AccountBadge account={account} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{account.name}{account.provider ? ` · ${account.provider}` : ""}</span>
    </span>
  );
}

export function FinanceRecordModal({ initial, defaultType, onClose, onSaved }: { initial?: FinanceRecord; defaultType?: FinanceRecord["type"]; onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const { financeAccounts, financeRecords: records, financeCurrency: currency } = useHealthData();
  const accounts = sortAccounts(financeAccounts.filter((account) => !account.deletedAt));
  const ownAccounts = accounts.filter((item) => !isDebtAccount(item));
  const debtAccounts = sortByLatestDebtRecord(accounts.filter((item) => isDebtAccount(item) && (!item.hiddenAt || item.id === initial?.destinationId)), records);
  const [type, setType] = useState<FinanceRecord["type"]>(initial?.type ?? defaultType ?? "expense");
  const [debtAction, setDebtAction] = useState<DebtAction>(initial?.debtAction ?? "borrow");
  const [amount, setAmount] = useState<number | null>(initial ? initial.amountMinor / MINOR_UNITS : null);
  const [accountId, setAccountId] = useState(initial?.accountId ?? ownAccounts[0]?.id ?? "");
  const [destinationId, setDestinationId] = useState<string | null>(initial?.destinationId ?? null);
  const [category, setCategory] = useState<string | undefined>(initial && initial.type !== "transfer" && initial.type !== "debt" ? initial.category : undefined);
  const [labels, setLabels] = useState<string[]>(initial?.labels ?? []);
  const [date, setDate] = useState<Dayjs | null>(initial ? dayjs(initial.occurredAt) : null);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [pending, setPending] = useState<string | null>(null);
  const [pendingOccurredAt, setPendingOccurredAt] = useState<string | null>(null);
  const saved = useRef(false);
  const account = accounts.find((item) => item.id === accountId);
  const person = debtAccounts.find((item) => item.id === destinationId);
  const day = useFinanceDay((date ?? dayjs()).format("YYYY-MM-DD"), true);
  useEffect(() => {
    if (pending && day.rows.some((record) => record.id === pending && (!pendingOccurredAt || record.occurredAt === pendingOccurredAt)) && !saved.current) {
      saved.current = true;
      onSaved();
      onClose();
    }
  }, [pending, pendingOccurredAt, day.rows, onSaved, onClose]);
  function save() {
    if (!user || !account || pending) return;
    const occurred = date ?? dayjs();
    const record: FinanceRecord = { id: initial?.id ?? crypto.randomUUID(), type, amountMinor: amount === null ? NaN : toMinor(amount), accountId, destinationId: type === "transfer" || type === "debt" ? destinationId : null, category: type === "transfer" ? "Transfer" : type === "debt" ? "Debt" : category ?? "", labels, date: occurred.format("YYYY-MM-DD"), occurredAt: occurred.toISOString(), description: description.trim(), debtAction: type === "debt" ? debtAction : null };
    if (initial) {
      setPending(record.id);
      setPendingOccurredAt(record.occurredAt);
      void editFinanceRecord(user.uid, initial, record, accounts).catch((error: unknown) => { setPending(null); message.error(error instanceof Error ? error.message : "Could not save the record."); });
      message.success(navigator.onLine ? "Record updated." : "Record saved offline. It will sync when you reconnect.");
      return;
    }
    const error = recordValidation(record, accounts);
    if (error) { message.error(error); return; }
    setPending(record.id);
    void addFinanceRecord(user.uid, record, accounts).catch(() => { setPending(null); message.error("Could not save the record."); });
    message.success(navigator.onLine ? "Record added." : "Record saved offline. It will sync when you reconnect.");
  }
  function remove() {
    if (!user || !initial || pending) return;
    void deleteFinanceRecord(user.uid, initial).catch(() => message.error("Could not delete the record."));
    message.success(navigator.onLine ? "Record deleted." : "Deleted offline. It will sync when you reconnect.");
    saved.current = true;
    onSaved();
    onClose();
  }
  return <AppModal open title={initial ? "Edit record" : "Add record"} onCancel={pending ? undefined : onClose} closable={!pending} mask={{ closable: !pending }} footer={<Flex justify={initial ? "space-between" : "flex-end"} align="center">
    {initial && <ConfirmDeleteButton ariaLabel="Delete record" tooltip="Delete record" hint="Tap again to delete this record" onConfirm={remove} />}
    <Button type="primary" disabled={!day.ready || day.error || !!pending} onClick={save}>{initial ? "Save changes" : "Add record"}</Button>
  </Flex>}>
    <Form layout="vertical" onFinish={save}>
      <Form.Item style={{ marginBottom: 16 }}><Segmented block aria-label="Record type" value={type} disabled={!!pending} onChange={(value: FinanceRecord["type"]) => { setType(value); setDestinationId(null); if (account && isDebtAccount(account)) setAccountId(ownAccounts[0]?.id ?? ""); }} options={[{ value: "expense", label: "Expense" }, { value: "income", label: "Income" }, { value: "transfer", label: "Transfer" }, { value: "debt", label: "Debt" }]} /></Form.Item>
      <Form.Item label="Amount" required style={{ marginBottom: 16 }}><InputNumber aria-label="Record amount" value={amount} disabled={!!pending} onChange={setAmount} min={0} precision={2} style={{ width: "100%" }} suffix={currency} /></Form.Item>
      {type === "debt" ? debtAccounts.length === 0 ? <Typography.Paragraph type="secondary" style={{ marginBottom: 24 }}>Add a debt account first: create an account with the type Debt for each person or lender, like Mom.</Typography.Paragraph> : <>
        <Form.Item label="Action" style={{ marginBottom: 16 }} extra={DEBT_ACTION_HINTS[debtAction]}><Segmented block value={debtAction} disabled={!!pending} onChange={setDebtAction} options={[{ value: "borrow", label: "Borrow" }, { value: "repay", label: "Repay" }, { value: "lend", label: "Lend" }, { value: "collect", label: "Collect" }]} /></Form.Item>
        <Flex gap={12} wrap style={{ rowGap: 0 }}>
        <Form.Item label="Person or lender" required style={{ flex: "1 1 180px", minWidth: 0, marginBottom: 16 }} extra={person ? `${person.name}: ${debtStatus(person, currency)}` : undefined}><Select aria-label="Debt account" value={destinationId} disabled={!!pending} onChange={setDestinationId} placeholder="Choose a debt account" options={debtAccounts.map((item) => ({ value: item.id, label: accountOption(item) }))} /></Form.Item>
        <Form.Item label="Your account" required style={{ flex: "1 1 180px", minWidth: 0, marginBottom: 16 }}><Select aria-label="Record account" value={accountId || undefined} disabled={!!pending} onChange={setAccountId} placeholder="Choose your account" options={ownAccounts.map((item) => ({ value: item.id, label: accountOption(item) }))} /></Form.Item>
        </Flex>
      </> : type === "transfer" ? <>
        <Flex align="flex-end" gap={8}>
          <Form.Item label="From account" required style={{ flex: 1, minWidth: 0, marginBottom: 16 }}><Select style={{ width: "100%" }} aria-label="Record account" value={accountId} disabled={!!pending} onChange={(value) => { setAccountId(value); setDestinationId(null); }} options={ownAccounts.map((item) => ({ value: item.id, label: accountOption(item) }))} /></Form.Item>
          <ArrowRightOutlined aria-hidden style={{ fontSize: 16, opacity: 0.6, paddingBottom: 24 }} />
          <Form.Item label="To account" required style={{ flex: 1, minWidth: 0, marginBottom: 16 }}><Select style={{ width: "100%" }} aria-label="Transfer destination" value={destinationId} disabled={!!pending} onChange={setDestinationId} options={ownAccounts.filter((item) => item.id !== accountId).map((item) => ({ value: item.id, label: accountOption(item) }))} /></Form.Item>
        </Flex>
      </> : <Flex gap={12} wrap style={{ rowGap: 0 }}>
        <Form.Item label="Account" required style={{ flex: "1 1 180px", minWidth: 0, marginBottom: 16 }}><Select aria-label="Record account" value={accountId} disabled={!!pending} onChange={(value) => { setAccountId(value); setDestinationId(null); }} options={ownAccounts.map((item) => ({ value: item.id, label: accountOption(item) }))} /></Form.Item>
        <Form.Item label="Category" required style={{ flex: "1 1 180px", minWidth: 0, marginBottom: 16 }}><CategorySelect ariaLabel="Record category" value={category} disabled={!!pending} onChange={setCategory} /></Form.Item>
      </Flex>}
      <Form.Item label="Labels" style={{ marginBottom: 16 }}><LabelMultiSelect ariaLabel="Record labels" value={labels} disabled={!!pending} onChange={setLabels} placeholder="Select labels" /></Form.Item>
      <MoreOptions summary={[date && date.format("MMM D, YYYY · h:mm A"), description.trim() && "Has a description"]}>
        <Form.Item label="Date and time" style={{ marginBottom: 0 }}><DatePicker aria-label="Record date and time" showTime value={date} disabled={!!pending} onChange={setDate} style={{ width: "100%" }} placeholder="Current date and time" /><Typography.Text type="secondary" style={{ fontSize: 12 }}>Leave blank to use the time you save.</Typography.Text></Form.Item>
        <Form.Item label="Description" style={{ marginBottom: 0 }}><Input.TextArea aria-label="Record description" value={description} disabled={!!pending} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} /></Form.Item>
      </MoreOptions>
      {day.error && <Typography.Text type="danger">Could not load this day. Close and retry.</Typography.Text>}
    </Form>
  </AppModal>;
}
