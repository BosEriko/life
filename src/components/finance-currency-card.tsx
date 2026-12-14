"use client";

import { App, Card, Select, Typography } from "antd";
import { DollarOutlined } from "@ant-design/icons";
import { useAuth } from "@/components/auth-provider";
import { useHealthData } from "@/components/health-data-provider";
import { CURRENCIES } from "@/lib/finance";
import { setFinanceCurrency } from "@/models/users/finance";
import { getWiseStatus } from "@/models/wise";

const NAMES = new Intl.DisplayNames("en", { type: "currency" });

export function FinanceCurrencyCard() {
  const { user } = useAuth();
  const { message, modal } = App.useApp();
  const { financeAccounts, financeCurrency, financeReady, financeError } = useHealthData();
  const synced = financeAccounts.filter((account) => !account.deletedAt && account.source === "wise");

  function save(currency: string) {
    if (!user) return;
    void setFinanceCurrency(user.uid, currency)
      .then(() => synced.length ? getWiseStatus(user).catch(() => undefined) : undefined)
      .catch(() => message.error("Could not update the currency."));
    message.success(navigator.onLine ? `Finance now shows ${currency}.` : "Currency saved offline. It will sync when you reconnect.");
  }

  function choose(currency: string) {
    if (currency === financeCurrency) return;
    if (!synced.length) { save(currency); return; }
    modal.confirm({
      title: `Change currency to ${currency}?`,
      content: `${synced.map((account) => account.name).join(", ")} will stop syncing with your Wise ${financeCurrency} balance. Imported records stay. You can link your Wise ${currency} balance afterwards.`,
      okText: "Change currency",
      onOk: () => save(currency),
    });
  }

  return (
    <Card size="small" title={<><DollarOutlined style={{ marginRight: 8 }} />Currency</>}>
      <Select
        aria-label="Finance currency"
        showSearch={{ optionFilterProp: "label" }}
        value={financeCurrency}
        onChange={choose}
        disabled={!financeReady || financeError}
        options={CURRENCIES.map((value) => ({ value, label: `${value} · ${NAMES.of(value)}` }))}
        style={{ width: "100%" }}
      />
      <Typography.Paragraph type="secondary" style={{ fontSize: 12, margin: "8px 0 0" }}>
        Used everywhere in Finance. Only changes the sign. Amounts aren&apos;t converted.
      </Typography.Paragraph>
    </Card>
  );
}
