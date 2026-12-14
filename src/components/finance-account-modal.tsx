"use client";

import { useEffect, useState } from "react";
import { App, AutoComplete, Button, Flex, Form, Input, InputNumber, Segmented, Select, ColorPicker, Typography } from "antd";
import { DeleteOutlined, EyeInvisibleOutlined, EyeOutlined } from "@ant-design/icons";
import { MoreOptions, OptionSwitch } from "@/components/more-options";
import { AppModal } from "@/components/app-modal";
import { useAuth } from "@/components/auth-provider";
import { useHealthData } from "@/components/health-data-provider";
import { ACCOUNT_TYPES, accountValidation, isDebtAccount, MINOR_UNITS, money, toMinor, type FinanceAccount } from "@/lib/finance";
import { getWiseStatus, linkWiseAccount, type WiseStatus } from "@/models/wise";
import { deleteFinanceAccount, editFinanceAccount, saveFinanceAccount, setFinanceAccountHidden } from "@/models/users/finance";
import { ConfirmActionButton } from "@/components/confirm-action-button";
import { LABEL_COLORS } from "@/lib/finance-labels";
import { AccountTypeIcon } from "@/components/finance-category-icon";


export function FinanceAccountModal({ initial = null, defaultType, onClose }: { initial?: FinanceAccount | null; defaultType?: string; onClose: () => void }) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [name, setName] = useState(initial?.name ?? "");
  const [color, setColor] = useState(initial?.color ?? "#326647");
  const [type, setType] = useState(initial?.type ?? defaultType ?? "Cash");
  const [amount, setAmount] = useState<number | null>(initial ? initial.initialMinor / MINOR_UNITS : 0);
  const [owed, setOwed] = useState<"owe" | "owed">(initial && initial.initialMinor > 0 ? "owed" : "owe");
  const [excluded, setExcluded] = useState(initial?.excludeFromStatistics ?? false);
  const [provider, setProvider] = useState(initial?.provider ?? "");
  const { financeAccounts, financeCurrency: currency } = useHealthData();
  const debt = isDebtAccount({ type });
  const personForm = initial ? isDebtAccount(initial) : defaultType === "Debt";
  const typeOptions = ACCOUNT_TYPES.filter((value) => value !== "Debt" && (value !== "Wise" || type === "Wise"));
  const linkedBefore = initial?.source === "wise";
  const [wiseStatus, setWiseStatus] = useState<WiseStatus | null>(null);
  const [wiseOn, setWiseOn] = useState(linkedBefore);
  useEffect(() => {
    if (!user || personForm) return;
    let active = true;
    getWiseStatus(user, true).then((next) => { if (active) setWiseStatus(next); }).catch(() => {});
    return () => { active = false; };
  }, [user, personForm]);
  const wiseLinks = wiseStatus?.connected ? wiseStatus.links : {};
  const wiseBalance = wiseStatus?.connected ? wiseStatus.balances?.find((balance) => balance.currency === currency) : undefined;
  const wiseLinkedNow = wiseStatus?.connected ? !!initial && wiseLinks[currency] === initial.id : linkedBefore;
  const wiseOwner = wiseLinks[currency] && !wiseLinkedNow ? financeAccounts.find((account) => account.id === wiseLinks[currency] && !account.deletedAt) : undefined;
  const wiseProblem = wiseLinkedNow ? null : wiseOwner ? `Your Wise ${currency} balance is already linked to ${wiseOwner.name}.` : wiseStatus?.connected && !wiseBalance ? `Your Wise has no ${currency} balance. Only a balance in your finance currency can sync.` : null;
  const wiseAvailable = wiseStatus?.connected === true || linkedBefore;
  const syncing = wiseOn && wiseAvailable;
  const knownProviders = [...new Set(financeAccounts.map((account) => account.provider?.trim()).filter((value): value is string => !!value))];
  function toggleHidden() {
    if (!user || !initial) return;
    const hidden = !initial.hiddenAt;
    void setFinanceAccountHidden(user.uid, initial.id, hidden).catch(() => message.error(`Could not ${hidden ? "hide" : "unhide"} ${initial.name}.`));
    onClose();
    message.success(hidden ? `${initial.name} hidden. Turn on Show hidden to see them again.` : `${initial.name} is visible again.`);
  }
  function remove() {
    if (!user || !initial) return;
    void deleteFinanceAccount(user.uid, initial.id).catch(() => message.error("Could not delete the account."));
    onClose();
    message.success(`${debt ? "Person" : "Account"} deleted. Existing records have been kept.`);
  }
  function save() {
    if (!user) return;
    if (syncing && wiseProblem) { message.error(wiseProblem); return; }
    const signed = amount === null ? null : debt ? (owed === "owe" ? -Math.abs(amount) : Math.abs(amount)) : amount;
    const initialMinor = syncing ? initial?.initialMinor ?? 0 : signed === null ? NaN : toMinor(signed);
    const accountType = syncing ? "Wise" : type;
    const account: FinanceAccount = { id: initial?.id ?? crypto.randomUUID(), name, color, type: accountType, initialMinor, balanceMinor: initialMinor, excludeFromStatistics: debt || excluded, provider };
    const error = accountValidation(account);
    if (error) { message.error(error); return; }
    const relink = syncing !== wiseLinkedNow;
    const operation = (initial ? editFinanceAccount(user.uid, account, initial) : saveFinanceAccount(user.uid, account))
      .then(() => relink ? linkWiseAccount(user, account.id, syncing).catch((linkError: Error) => message.error(linkError.message)) : undefined);
    void operation.catch(() => message.error(initial && initialMinor !== initial.initialMinor ? "Could not update the initial amount. Connect to the internet and try again." : "Could not save the account."));
    if (relink && syncing) message.loading({ key: "wise-link", content: "Linking to Wise and importing your activity…", duration: 3 });
    onClose();
    if (initial && initialMinor !== initial.initialMinor) message.info("Updating the initial amount…");
    else message.success(navigator.onLine ? `${debt ? "Person" : "Account"} ${initial ? "updated" : "added"}.` : `${debt ? "Person" : "Account"} saved offline. It will sync when you reconnect.`);
  }
  return <AppModal open title={initial ? (isDebtAccount(initial) ? "Edit person" : "Edit account") : debt ? "Add person" : "Add account"} onCancel={onClose} footer={<Flex justify="space-between" gap={12} wrap>
    {initial && personForm ? <Button icon={initial.hiddenAt ? <EyeOutlined /> : <EyeInvisibleOutlined />} onClick={toggleHidden}>{initial.hiddenAt ? "Unhide" : "Hide"}</Button> : initial ? <ConfirmActionButton icon={<DeleteOutlined />} idleLabel={debt ? "Delete person" : "Delete account"} armedLabel="Confirm delete" ariaLabel={debt ? "Delete person" : "Delete account"} hint={`Tap again to delete this ${debt ? "person" : "account"}. Existing records will be kept.`} onConfirm={remove} /> : <span />}
    <Button type="primary" onClick={save}>{initial ? "Save changes" : debt ? "Add person" : "Add account"}</Button>
  </Flex>}>
    <Form layout="vertical" onFinish={save}>
      <Form.Item label={debt ? "Person or lender" : "Account name"} required style={{ marginBottom: 16 }}><Flex gap={8}><ColorPicker aria-label="Pick account color" value={color} disabledAlpha presets={[{ label: "Colors", colors: ["#326647", ...LABEL_COLORS] }]} onChangeComplete={(value) => setColor(value.toHexString().toUpperCase())} /><Input aria-label="Account name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder={debt ? "e.g. Mom or a friend" : undefined} autoFocus /></Flex></Form.Item>
      {!syncing && <Flex gap={12} wrap style={{ rowGap: 0 }}>
      {!personForm && <Form.Item label="Account type" required style={{ flex: "1 1 180px", minWidth: 0, marginBottom: 16 }}><Select aria-label="Account type" value={type} onChange={setType} options={typeOptions.map((value) => ({ value, label: <span><AccountTypeIcon type={value} style={{ marginRight: 8 }} />{value}</span> }))} /></Form.Item>}
      <Form.Item label={debt ? "Starting balance" : "Initial amount"} required style={{ flex: "1 1 180px", minWidth: 0, marginBottom: 16 }} extra={initial ? "Changing the initial amount adjusts the balance and requires an internet connection." : undefined}>
        {debt ? <>
          <InputNumber aria-label="Initial amount" value={amount === null ? null : Math.abs(amount)} onChange={setAmount} min={0} precision={2} style={{ width: "100%" }} prefix={owed === "owe" ? "−" : "+"} suffix={currency} />
          <Segmented block aria-label="Who owes whom" value={owed} onChange={setOwed} options={[{ value: "owe", label: "I owe them" }, { value: "owed", label: "They owe me" }]} style={{ marginTop: 8 }} />
        </> : <InputNumber aria-label="Initial amount" value={amount} onChange={setAmount} precision={2} style={{ width: "100%" }} suffix={currency} />}
      </Form.Item>
      </Flex>}
      {!personForm && <MoreOptions summary={[provider.trim(), syncing && `Synced with Wise ${currency}`, excluded && "Excluded from statistics"]}>
        <Form.Item label="Provider" style={{ marginBottom: 0 }}><AutoComplete aria-label="Account provider" value={provider} onChange={setProvider} maxLength={120} placeholder="Optional, e.g. GCash, Metrobank, Maya" options={knownProviders.filter((value) => value.toLowerCase().includes(provider.trim().toLowerCase()) && value !== provider).map((value) => ({ value }))} /></Form.Item>
        <Form.Item label="Sync with" style={{ marginBottom: 0 }}><Select aria-label="Sync with" value={wiseOn ? "wise" : "none"} onChange={(value) => { const on = value === "wise"; setWiseOn(on); if (!on && type === "Wise") setType("Bank account"); }}
          options={[{ value: "none", label: "None" }, { value: "wise", disabled: !wiseAvailable, label: wiseAvailable ? "Wise" : "Wise · connect it in Profile › Finance first" }]} /></Form.Item>
        {syncing && <Form.Item label="Wise balance" style={{ marginBottom: 0 }}>
          {wiseProblem ? <Typography.Text type="danger">{wiseProblem}</Typography.Text> : wiseStatus === null ? <Typography.Text type="secondary">Loading your Wise balance…</Typography.Text> : <Flex justify="space-between" gap={12}><span>{currency} balance</span>{wiseBalance && <span style={{ fontVariantNumeric: "tabular-nums" }}>{money(wiseBalance.amountMinor, currency)}</span>}</Flex>}
        </Form.Item>}
        <OptionSwitch label="Exclude from statistics" hint="Leave this account out of totals, charts and your emergency fund." checked={excluded} onChange={setExcluded} />
      </MoreOptions>}
    </Form>
  </AppModal>;
}
