"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Alert, App, Button, Card, Checkbox, Empty, Flex, Grid, Input, Pagination, Select, Spin, Tag, Typography, theme } from "antd";
import { CopyOutlined, EditOutlined, EyeInvisibleOutlined, EyeOutlined, HolderOutlined, LockOutlined, PlusOutlined, SearchOutlined, SyncOutlined, TransactionOutlined, UnlockOutlined, UserAddOutlined, WalletOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { PageHeading } from "@/components/page-heading";
import { AppModal } from "@/components/app-modal";
import { FinanceAccountModal } from "@/components/finance-account-modal";
import { accountOption, FinanceRecordModal } from "@/components/finance-record-modal";
import { useAuth } from "@/components/auth-provider";
import { useHealthData } from "@/components/health-data-provider";
import { useFinanceHistory } from "@/components/use-health-history";
import { ACCOUNT_TYPES, accountTextColor, debtStatus, isDebtAccount, money, recordValidation, sortAccounts, sortByLatestDebtRecord, type DebtAction, type FinanceAccount, type FinanceRecord } from "@/lib/finance";
import { mergeById } from "@/lib/merge-records";
import { autoSyncWise } from "@/models/wise";
import { addFinanceRecord, deleteFinanceAccount, deleteFinanceRecord, reorderFinanceAccounts, setFinanceAccountHidden, setFinanceAccountsLocked } from "@/models/users/finance";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { FinanceOverview } from "@/components/finance-overview";
import { EmergencyFundBanner } from "@/components/emergency-fund-banner";
import { DebtProgressCard } from "@/components/debt-progress-card";
import { AccountBadge, AccountTypeIcon, CategoryBadge } from "@/components/finance-category-icon";
import { categoryPath, recordBadge, resolveCategory } from "@/lib/finance-categories";
import { CategoryMultiSelect } from "@/components/finance-category-select";
import { mergeSubsetOrder } from "@/lib/reorder";

const DEBT_VERBS: Record<DebtAction, string> = { borrow: "Borrowed from", repay: "Repaid", lend: "Lent to", collect: "Collected from" };
import { SortableList } from "@/components/sortable-list";
import { FinanceEntryRow } from "@/components/finance-entry-row";
import { LabelTags } from "@/components/finance-label-select";
import { recordLabels } from "@/lib/finance-labels";
import { Tip } from "@/components/tip";
import { EmptyState } from "@/components/empty-state";

export function FinanceWorkspace({ view }: { view: "dashboard" | "accounts" | "records" | "debts" }) {
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const { user } = useAuth();
  const screens = Grid.useBreakpoint();
  const { financeAccounts: allAccounts, financeAccountsLocked: locked, financeRecords: records, financeCategories, financeLabels, financeReady, financeError, cutoff } = useHealthData();
  const categoryName = (record: FinanceRecord) => record.type === "transfer" ? "Transfer" : record.type === "debt" ? "Debt" : categoryPath(financeCategories, resolveCategory(financeCategories, record.category));
  const accounts = sortAccounts(allAccounts.filter((account) => !account.deletedAt));
  const ownAccounts = accounts.filter((account) => !isDebtAccount(account));
  const debtAccounts = accounts.filter(isDebtAccount);
  const wiseLinked = accounts.some((account) => account.source === "wise");
  useEffect(() => {
    if (!user || !wiseLinked) return;
    autoSyncWise(user)?.catch((error: Error) => message.warning({ key: "wise-sync", content: `Wise sync failed: ${error.message}` }));
  }, [user, wiseLinked, message]);
  const [showHidden, setShowHidden] = useState(false);
  const [personId, setPersonId] = useState<string | null>(null);
  const history = useFinanceHistory(view === "records" || view === "debts", cutoff);
  const [modal, setModal] = useState<"account" | "record" | null>(null);
  const [editingAccount, setEditingAccount] = useState<FinanceAccount | null>(null);
  const [editingRecord, setEditingRecord] = useState<FinanceRecord | null>(null);
  const [accountId, setAccountId] = useState("all");
  const [recordType, setRecordType] = useState("all");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [accountType, setAccountType] = useState("all");
  const [currency, setCurrency] = useState("all");
  const [statisticsFilter, setStatisticsFilter] = useState("all");
  const [page, setPage] = useState(1);
  const accountNames = new Map(allAccounts.map((account) => [account.id, `${account.name}${account.deletedAt ? " (deleted)" : ""}`]));
  const allRecords = mergeById(records, history.rows);
  const query = search.trim().toLowerCase();
  const filteredAccounts = ownAccounts.filter((account) => (accountType === "all" || account.type === accountType)
    && (currency === "all" || account.currency === currency)
    && (statisticsFilter === "all" || account.excludeFromStatistics === (statisticsFilter === "excluded"))
    && (!query || `${account.name} ${account.provider ?? ""}`.toLowerCase().includes(query)));
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const saveOrder = (order: string[]) => {
    if (user) void reorderFinanceAccounts(user.uid, order).catch(() => message.error("Could not save the new order."));
  };
  const saveSubsetOrder = (order: string[]) => saveOrder(mergeSubsetOrder(accounts.map((account) => account.id), order));
  const handle = locked ? null : <span aria-hidden style={{ display: "inline-flex", opacity: 0.7 }}><HolderOutlined /></span>;
  const reorderHint = locked ? "" : " Press Space to pick up and reorder.";
  const removeAccount = (account: FinanceAccount) => {
    if (!user) return;
    void deleteFinanceAccount(user.uid, account.id).catch(() => message.error("Could not delete the account."));
    message.success("Account deleted. Existing records have been kept.");
  };
  const removeRecord = (record: FinanceRecord) => {
    if (!user) return;
    void deleteFinanceRecord(user.uid, record).catch(() => message.error("Could not delete the record."));
    message.success(navigator.onLine ? "Record deleted." : "Deleted offline. It will sync when you reconnect.");
    history.refresh();
  };
  const duplicateRecord = (record: FinanceRecord) => {
    if (!user) return;
    const now = dayjs();
    const copy: FinanceRecord = { ...record, id: crypto.randomUUID(), labels: [...record.labels], date: now.format("YYYY-MM-DD"), occurredAt: now.toISOString() };
    delete copy.taskId;
    delete copy.wiseId;
    const error = recordValidation(copy, allAccounts);
    if (error) { message.error(error); return; }
    void addFinanceRecord(user.uid, copy, allAccounts).catch(() => message.error("Could not duplicate the record."));
    message.success(navigator.onLine ? "Record duplicated." : "Duplicated offline. It will sync when you reconnect.");
    history.refresh();
  };
  const toggleHidden = (account: FinanceAccount) => {
    if (!user) return;
    const hidden = !account.hiddenAt;
    void setFinanceAccountHidden(user.uid, account.id, hidden).catch(() => message.error(`Could not ${hidden ? "hide" : "unhide"} ${account.name}.`));
    message.success(hidden ? `${account.name} hidden. Turn on Show hidden to see them again.` : `${account.name} is visible again.`);
  };
  const lastDebtRecord = new Map<string, string>();
  for (const record of allRecords) if (record.type === "debt" && record.destinationId && record.occurredAt > (lastDebtRecord.get(record.destinationId) ?? "")) lastDebtRecord.set(record.destinationId, record.occurredAt);
  const accountRow = (account: FinanceAccount, draggable = true) => (
    <FinanceEntryRow
      icon={<>{draggable && handle}<AccountBadge account={account} size={20} /></>}
      title={account.name}
      meta={`${account.type} · ${account.currency}${account.provider ? ` · ${account.provider}` : ""}${isDebtAccount(account) ? ` · ${debtStatus(account)}` : account.excludeFromStatistics ? " · Excluded from statistics" : ""}${isDebtAccount(account) && !draggable ? ` · ${lastDebtRecord.has(account.id) ? `Last record ${dayjs(lastDebtRecord.get(account.id)).format("MMM D, YYYY")}` : "No records yet"}` : ""}`}
      amount={money(account.balanceMinor, account.currency)}
      actions={<>
        <Button type="text" size="small" icon={<EditOutlined />} aria-label={`Edit ${account.name}`} onClick={(event) => { event.stopPropagation(); setEditingAccount(account); }} />
        {isDebtAccount(account) ? <Tip title={account.hiddenAt ? "Unhide" : "Hide"}><Button type="text" size="small" icon={account.hiddenAt ? <EyeOutlined /> : <EyeInvisibleOutlined />} aria-label={`${account.hiddenAt ? "Unhide" : "Hide"} ${account.name}`} onClick={(event) => { event.stopPropagation(); toggleHidden(account); }} /></Tip> : <ConfirmDeleteButton ariaLabel={`Delete ${account.name}`} tooltip="Delete account" hint="Tap again to delete this account. Existing records will be kept." onConfirm={() => removeAccount(account)} />}
      </>}
    >
      {(account.source === "wise" || account.hiddenAt) && <Flex gap={4} wrap style={{ marginTop: 8 }}>
        {account.source === "wise" && <Tag icon={<SyncOutlined />} color="green" title="Synced from Wise" style={{ marginInlineEnd: 0 }}>Synced</Tag>}
        {account.hiddenAt && <Tag style={{ marginInlineEnd: 0 }}>Hidden</Tag>}
      </Flex>}
    </FinanceEntryRow>
  );
  const accountCardStyle = (account: FinanceAccount) => ({ minWidth: 0, position: "relative" as const, overflow: "hidden", background: account.color, borderColor: account.color, color: accountTextColor(account.color) });
  const compactCards = screens.sm === false;
  const accountCardBody = (account: FinanceAccount) => compactCards ? (
    <Flex align="center" gap={10}>
      <AccountTypeIcon type={account.type} style={{ fontSize: 16, opacity: 0.85, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        <Typography.Text strong style={{ color: "inherit" }}>{account.name}</Typography.Text>
        {account.provider && <Typography.Text style={{ color: "inherit", opacity: 0.85, fontSize: 12 }}> · {account.provider}</Typography.Text>}
      </div>
      <span style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{isDebtAccount(account) ? debtStatus(account) : money(account.balanceMinor, account.currency)}</span>
      {handle}
    </Flex>
  ) : (
    <>
              <AccountTypeIcon type={account.type} style={{ position: "absolute", right: -10, bottom: -13, fontSize: 78, opacity: 0.14, pointerEvents: "none" }} />
              <div style={{ position: "relative" }}>
              <Flex gap={8} align="start" justify="space-between"><div style={{ minWidth: 0 }}><Typography.Text strong style={{ display: "block", color: "inherit", overflowWrap: "anywhere" }}>{account.name}</Typography.Text>{account.provider && <Typography.Text style={{ display: "block", color: "inherit", opacity: 0.85, fontSize: 12, overflowWrap: "anywhere" }}>{account.provider}</Typography.Text>}</div><Flex align="center" gap={6} style={{ flexShrink: 0 }}>{account.source === "wise" && <span title="Synced from Wise" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "1px 8px", borderRadius: 999, background: "rgba(0, 0, 0, 0.22)", fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}><SyncOutlined />Synced</span>}{handle}</Flex></Flex>
              <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2, margin: 0, overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}>{money(account.balanceMinor, account.currency)}</div>
              {isDebtAccount(account) && <Typography.Text style={{ display: "block", color: "inherit", opacity: 0.85, fontSize: 12 }}>{debtStatus(account)}</Typography.Text>}
              </div>
    </>
  );
  const hiddenCount = debtAccounts.filter((account) => account.hiddenAt).length;
  const people = sortByLatestDebtRecord(debtAccounts
    .filter((account) => (showHidden || !account.hiddenAt) && (currency === "all" || account.currency === currency) && (!query || account.name.toLowerCase().includes(query))), allRecords);
  const accountListCard = (list: FinanceAccount[], tour: string, emptyText: string) => (
    <Card data-tour={tour} styles={{ body: { padding: list.length ? 20 : 24 } }} style={{ boxShadow: token.boxShadowTertiary }}>
            {list.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} /> :
              <Flex vertical gap={10}><SortableList ids={list.map((account) => account.id)} layout="list" disabled={!financeReady || financeError || locked} onReorder={saveSubsetOrder}
                renderOverlay={(id) => { const account = accountsById.get(id); return account ? <div style={{ padding: "14px 16px", background: `linear-gradient(${token.colorFillSecondary}, ${token.colorFillSecondary}), ${token.colorBgContainer}`, borderRadius: token.borderRadius }}>{accountRow(account)}</div> : null; }}
                renderItem={(id, { ref, style, handlers }) => { const account = accountsById.get(id); if (!account) return null; return <div key={id} ref={ref} {...handlers} className="reorder-item" aria-label={`${account.name}.${reorderHint}`} style={{ ...style, padding: "14px 16px", cursor: locked ? undefined : "grab", borderRadius: token.borderRadius, background: token.colorFillSecondary }}>
                  {accountRow(account)}
                </div>; }} /></Flex>}
          </Card>
  );
  const accountFilter = accounts.some((account) => account.id === accountId) ? accountId : "all";
  const categoryFilter = new Set(categoryIds);
  const filtered = allRecords.filter((record) =>
    (accountFilter === "all" || record.accountId === accountFilter || record.destinationId === accountFilter)
    && (categoryFilter.size === 0 || (record.type !== "transfer" && record.type !== "debt" && categoryFilter.has(resolveCategory(financeCategories, record.category).id)))
    && (recordType === "all" || record.type === recordType)
    && (!query || [record.description, categoryName(record), ...recordLabels(financeLabels, record.labels).map((label) => label.name), accountNames.get(record.accountId), accountNames.get(record.destinationId ?? "")].join(" ").toLowerCase().includes(query)),
  ).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id));
  const recordItem = (record: FinanceRecord, withDate = false) => (
    <div key={record.id} style={{ padding: "14px 16px", borderRadius: token.borderRadius, background: token.colorFillSecondary }}>
      <FinanceEntryRow
        icon={<CategoryBadge category={recordBadge(financeCategories, record)} size={20} />}
        title={record.type === "debt" && record.debtAction ? `${DEBT_VERBS[record.debtAction]} ${accountNames.get(record.destinationId ?? "") ?? "Unknown account"}` : categoryName(record)}
        meta={`${accountNames.get(record.accountId) ?? "Unknown account"}${record.destinationId && record.type !== "debt" ? ` → ${accountNames.get(record.destinationId) ?? "Unknown account"}` : ""} · ${dayjs(record.occurredAt).format(withDate ? "MMM D, YYYY · h:mm A" : "h:mm A")}`}
        amount={`${recordSign(record)}${money(record.amountMinor, record.currency)}`}
        amountColor={recordSign(record) === "+" ? token.colorSuccess : recordSign(record) === "−" ? token.colorError : token.colorText}
        actions={<>
          <Tip title="Duplicate"><Button type="text" size="small" icon={<CopyOutlined />} aria-label={`Duplicate ${categoryName(record)} record`} onClick={() => duplicateRecord(record)} /></Tip>
          <Button type="text" size="small" icon={<EditOutlined />} aria-label={`Edit ${categoryName(record)} record`} onClick={() => setEditingRecord(record)} />
          <ConfirmDeleteButton ariaLabel={`Delete ${categoryName(record)} record`} tooltip="Delete record" hint="Tap again to delete this record" onConfirm={() => removeRecord(record)} />
        </>}
      >
        {record.description && <Typography.Paragraph style={{ margin: "8px 0 0", whiteSpace: "pre-wrap" }}>{record.description}</Typography.Paragraph>}
        <LabelTags ids={record.labels} />
      </FinanceEntryRow>
    </div>
  );
  const person = personId ? debtAccounts.find((account) => account.id === personId) ?? null : null;
  const personRecords = person ? allRecords.filter((record) => record.type === "debt" && record.destinationId === person.id).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id)) : [];
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / 20)));
  const filterLayout = { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 16, alignItems: "start" } as const;
  const filterRow = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12, alignItems: "end" } as const;


  return (
    <div style={{ minWidth: 0 }}>
      <PageHeading title={view === "dashboard" ? "Finance" : view === "accounts" ? "Accounts" : view === "debts" ? "Debts" : "Records"} subtitle={view === "dashboard" ? "Your accounts, everyday spending, and money coming in." : view === "accounts" ? "Your money, organized by account." : view === "debts" ? "The people you borrow from or lend to, and where each one stands." : "Every expense, income, transfer, and debt in one place."} extra={<>
        <Button icon={view === "debts" ? <UserAddOutlined /> : <WalletOutlined />} disabled={!financeReady || financeError} onClick={() => setModal("account")}>{view === "debts" ? "Add person" : "Add account"}</Button>
        <Button type="primary" icon={<TransactionOutlined />} disabled={!financeReady || financeError || ownAccounts.length === 0} onClick={() => setModal("record")}>Add record</Button>
      </>} />
      {financeError && <Alert type="error" title="Could not load your finance data. Reload to try again." style={{ marginBottom: 24 }} />}
      {!financeReady ? <Spin /> : <>
        {view === "debts" && debtAccounts.length > 0 && <DebtProgressCard accounts={debtAccounts} records={allRecords} />}
        {view === "debts" && (debtAccounts.length === 0 ? <Card style={{ marginBottom: 24 }}><EmptyState title="No one yet" description="Add a person you borrow from or lend to, like Mom or a friend." action={<Button type="primary" icon={<UserAddOutlined />} disabled={financeError} onClick={() => setModal("account")}>Add person</Button>} /></Card> : <div style={filterLayout}>
          <Card data-tour="filters" title="Filters" size="small" style={{ minWidth: 0, boxShadow: token.boxShadowTertiary }}>
            <div style={filterRow}>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Search</Typography.Text>
                <Input aria-label="Search people" prefix={<SearchOutlined />} placeholder="Search people…" value={search} onChange={(event) => setSearch(event.target.value)} allowClear />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Currency</Typography.Text>
                <Select aria-label="Filter people by currency" value={currency} onChange={setCurrency} style={{ width: "100%" }} options={[{ value: "all", label: "All currencies" }, ...[...new Set(debtAccounts.map((account) => account.currency))].map((value) => ({ value, label: value }))]} />
              </div>
              <Checkbox checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} style={{ height: token.controlHeight, alignItems: "center" }}>Show hidden{hiddenCount ? ` (${hiddenCount})` : ""}</Checkbox>
            </div>
          </Card>
          <div style={{ minWidth: 0 }}>
            <Card data-tour="finance-accounts" styles={{ body: { padding: people.length ? 20 : 24 } }} style={{ boxShadow: token.boxShadowTertiary }}>
              {people.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={hiddenCount && !showHidden && !query && currency === "all" ? "Everyone is hidden. Turn on Show hidden to see them." : "No one matches these filters."} /> :
                <Flex vertical gap={10}>{people.map((account) => <div key={account.id} role="button" tabIndex={0} aria-label={`Show records with ${account.name}`} onClick={() => setPersonId(account.id)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); setPersonId(account.id); } }} className="debt-person-row" style={{ "--row-accent": token.colorPrimary, padding: "14px 16px", borderRadius: token.borderRadius, background: token.colorFillSecondary, opacity: account.hiddenAt ? 0.7 : 1, cursor: "pointer" } as CSSProperties}>{accountRow(account, false)}</div>)}</Flex>}
            </Card>
          </div>
        </div>)}
        {view !== "records" && view !== "debts" && <>
        {view === "dashboard" && <EmergencyFundBanner />}
        {view === "dashboard" && <Flex align="center" justify="space-between" gap={12} style={{ marginBottom: 16 }}>
          <Typography.Title level={2} style={{ fontSize: 18, margin: 0 }}>Accounts</Typography.Title>
          {ownAccounts.length > 1 && <Tip title={locked ? "Unlock to reorder accounts" : "Lock account order"}>
            <Button
              type="text"
              size="small"
              aria-label={locked ? "Unlock account order" : "Lock account order"}
              aria-pressed={locked}
              icon={locked ? <LockOutlined /> : <UnlockOutlined />}
              disabled={!financeReady || financeError}
              onClick={() => { if (user) void setFinanceAccountsLocked(user.uid, !locked).catch(() => message.error("Could not update the lock.")); }}
              style={{ color: locked ? token.colorPrimary : token.colorTextSecondary, marginBlock: -6 }}
            />
          </Tip>}
        </Flex>}
        {view === "accounts" ? <div style={filterLayout}>
          <Card data-tour="filters" title="Filters" size="small" style={{ minWidth: 0, boxShadow: token.boxShadowTertiary }}>
            <div style={filterRow}>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Search</Typography.Text>
                <Input aria-label="Search accounts" prefix={<SearchOutlined />} placeholder="Search accounts…" value={search} onChange={(event) => setSearch(event.target.value)} allowClear />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Type</Typography.Text>
                <Select aria-label="Filter accounts by type" value={accountType} onChange={setAccountType} style={{ width: "100%" }} options={[{ value: "all", label: "All account types" }, ...ACCOUNT_TYPES.filter((value) => value !== "Debt").map((value) => ({ value, label: value }))]} />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Currency</Typography.Text>
                <Select aria-label="Filter accounts by currency" value={currency} onChange={setCurrency} style={{ width: "100%" }} options={[{ value: "all", label: "All currencies" }, ...[...new Set(ownAccounts.map((account) => account.currency))].map((value) => ({ value, label: value }))]} />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Statistics</Typography.Text>
                <Select aria-label="Filter accounts by statistics" value={statisticsFilter} onChange={setStatisticsFilter} style={{ width: "100%" }} options={[{ value: "all", label: "All statistics settings" }, { value: "included", label: "Included in statistics" }, { value: "excluded", label: "Excluded from statistics" }]} />
              </div>
            </div>
          </Card>
          <div style={{ minWidth: 0 }}>
        {ownAccounts.length === 0 ? <Card><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Add your first account to start tracking your money."><Button type="primary" icon={<PlusOutlined />} onClick={() => setModal("account")}>Create account</Button></Empty></Card> :
          accountListCard(filteredAccounts, "finance-accounts", "No accounts match these filters.")}
          </div>
        </div> : <>
        {ownAccounts.length === 0 ? <Card><Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Add your first account to start tracking your money."><Button type="primary" icon={<PlusOutlined />} onClick={() => setModal("account")}>Create account</Button></Empty></Card> :
          <div className="account-cards" data-tour="finance-accounts">
            {filteredAccounts.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No accounts match these filters." />}
            <SortableList ids={filteredAccounts.map((account) => account.id)} layout="grid" disabled={!financeReady || financeError || locked} onReorder={saveSubsetOrder}
              renderOverlay={(id) => { const account = accountsById.get(id); return account ? <Card styles={{ body: { padding: compactCards ? "10px 14px" : 16 } }} style={{ ...accountCardStyle(account), height: "100%" }}>{accountCardBody(account)}</Card> : null; }}
              renderItem={(id, { ref, style, handlers, wasDragged }) => { const account = accountsById.get(id); if (!account) return null; return <Card key={id} ref={ref} {...handlers} styles={{ body: { padding: compactCards ? "10px 14px" : 16 } }} className="reorder-item" role="button" tabIndex={0} aria-label={`Edit ${account.name}.${reorderHint}`} onClick={() => { if (!wasDragged()) setEditingAccount(account); }} onKeyDown={(event) => { handlers.onKeyDown?.(event); if (event.key === "Enter") { event.preventDefault(); setEditingAccount(account); } }} style={{ ...accountCardStyle(account), ...style, cursor: "pointer" }}>
                {accountCardBody(account)}
              </Card>; }} />
            {view === "dashboard" && <button type="button" className="add-account-tile" disabled={!financeReady || financeError} onClick={() => setModal("account")} style={{ "--tile-border": token.colorBorder, "--tile-text": token.colorTextSecondary, "--tile-accent": token.colorPrimary, borderRadius: token.borderRadiusLG } as React.CSSProperties}>
              <PlusOutlined /> Add Account
            </button>}
          </div>}
        </>}
        </>}

        {view === "dashboard" && ownAccounts.length > 0 && <FinanceOverview />}

        {view === "records" && <div style={filterLayout}>
          <Card data-tour="filters" title="Filters" size="small" style={{ minWidth: 0, boxShadow: token.boxShadowTertiary }}>
            <div style={filterRow}>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Search</Typography.Text>
                <Input aria-label="Search records" prefix={<SearchOutlined />} placeholder="Records, categories, labels…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} allowClear />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Account</Typography.Text>
                <Select aria-label="Filter records by account" value={accountFilter} onChange={(value) => { setAccountId(value); setPage(1); }} style={{ width: "100%" }} options={[{ value: "all", label: "All accounts", search: "All accounts" }, ...ownAccounts.map((account) => ({ value: account.id, search: `${account.name} ${account.provider ?? ""}`, label: accountOption(account) }))]} showSearch={{ optionFilterProp: "search" }} />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Category</Typography.Text>
                <CategoryMultiSelect className="placeholder-as-value" ariaLabel="Filter records by category" placeholder="All categories" value={categoryIds} onChange={(ids) => { setCategoryIds(ids); setPage(1); }} />
              </div>
              <div>
                <Typography.Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 4 }}>Type</Typography.Text>
                <Select aria-label="Filter records by type" value={recordType} onChange={(value) => { setRecordType(value); setPage(1); }} style={{ width: "100%" }} options={[{ value: "all", label: "All record types" }, { value: "expense", label: "Expenses" }, { value: "income", label: "Income" }, { value: "transfer", label: "Transfers" }, { value: "debt", label: "Debts" }]} />
              </div>
            </div>
          </Card>
          <div style={{ minWidth: 0 }}>
        {!history.ready && !history.error && <Typography.Paragraph type="secondary">Loading older records…</Typography.Paragraph>}
        {history.error && <Alert type="warning" title="Older records could not be loaded." action={<Button size="small" onClick={history.refresh}>Retry</Button>} style={{ marginBottom: 16 }} />}
        {filtered.length === 0 ? <Card>{allRecords.length ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No records match these filters." /> : ownAccounts.length === 0 ? <EmptyState title="Add an account first" description="Start with your cash, bank, or e-wallet." action={<Button type="primary" icon={<WalletOutlined />} disabled={financeError} onClick={() => setModal("account")}>Add account</Button>} /> : <EmptyState title="No records yet" description="Track an expense or income to update your balance." action={<Button type="primary" icon={<TransactionOutlined />} disabled={financeError} onClick={() => setModal("record")}>Add your first record</Button>} />}</Card> :
          <Flex vertical gap={16} data-tour="finance-records">{recordDays(filtered.slice((currentPage - 1) * 20, currentPage * 20)).map(([date, dayRecords]) => <Card key={date} styles={{ body: { padding: 20 } }} style={{ boxShadow: token.boxShadowTertiary }}>
            <Flex align="baseline" justify="space-between" gap={8} wrap style={{ marginBottom: 14 }}>
              <Typography.Text style={{ fontSize: 16 }}>{dayjs(date).format("dddd, MMMM D, YYYY")}</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{dayRecords.length} {dayRecords.length === 1 ? "record" : "records"}</Typography.Text>
            </Flex>
            <Flex vertical gap={10}>{dayRecords.map((record) => recordItem(record))}</Flex>
          </Card>)}</Flex>}
        {filtered.length > 0 && <Flex justify="center" style={{ marginTop: 20 }}><Pagination current={currentPage} onChange={setPage} pageSize={20} total={filtered.length} size="small" simple={screens.md !== true} showSizeChanger={false} /></Flex>}
          </div>
        </div>}
      </>}
      {modal === "account" && <FinanceAccountModal defaultType={view === "debts" ? "Debt" : undefined} onClose={() => setModal(null)} />}
      {editingAccount && <FinanceAccountModal key={editingAccount.id} initial={editingAccount} onClose={() => setEditingAccount(null)} />}
      {modal === "record" && <FinanceRecordModal defaultType={view === "debts" && debtAccounts.length > 0 ? "debt" : undefined} onClose={() => setModal(null)} onSaved={history.refresh} />}
      {person && <AppModal open title={person.name} onCancel={() => setPersonId(null)} footer={null} width={640}>
        <Flex align="baseline" justify="space-between" gap={8} wrap style={{ marginBottom: 16 }}>
          <Typography.Text strong style={{ fontSize: 16 }}>{debtStatus(person)}</Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>{personRecords.length} {personRecords.length === 1 ? "record" : "records"}{!history.ready && !history.error ? " · loading older records…" : ""}</Typography.Text>
        </Flex>
        {history.error && <Alert type="warning" title="Older records could not be loaded." action={<Button size="small" onClick={history.refresh}>Retry</Button>} style={{ marginBottom: 16 }} />}
        {personRecords.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={`No records with ${person.name} yet.`} /> : <Flex vertical gap={10}>{personRecords.map((record) => recordItem(record, true))}</Flex>}
      </AppModal>}
      {editingRecord && <FinanceRecordModal key={editingRecord.id} initial={editingRecord} onClose={() => setEditingRecord(null)} onSaved={history.refresh} />}
    </div>
  );
}

function recordDays(records: FinanceRecord[]) {
  const days = new Map<string, FinanceRecord[]>();
  for (const record of records) days.set(record.date, [...(days.get(record.date) ?? []), record]);
  return [...days.entries()];
}

function recordSign(record: FinanceRecord) {
  if (record.type === "income" || (record.type === "debt" && (record.debtAction === "borrow" || record.debtAction === "collect"))) return "+";
  if (record.type === "expense" || record.type === "debt") return "−";
  return "";
}
