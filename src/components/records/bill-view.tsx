import React from 'react';
import { View } from 'react-native';
import { ListTile, Tile, TileRow } from '@/components/bento';
import { Chip, makeStyles, StateView, Text } from '@/theme';
import { METHODS, money, termName, type Bill } from '@/services/records-api';
import { dayLabel } from '@/utils/time';

/** A student's school fees: what's left, each term, how to pay the school, and receipts. */
export function BillView({ bill }: { bill: Bill }) {
  const styles = useStyles();
  const m = (n: number) => money(n, bill.currency);
  if (!bill.terms.length) return <StateView kind="empty" icon="receipt-outline" title="No fees yet" body="The school hasn’t added any fees." />;
  const line = (label: string, value: string, strong = false) => (
    <View key={label} style={styles.line} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant={strong ? 'subhead' : 'callout'} color={strong ? 'text' : 'text-muted'} style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant={strong ? 'headline' : 'callout'}>{value}</Text>
    </View>
  );
  return (
    <>
      <Tile tone="tint">
        <Text variant="eyebrow" color="on-tint">
          {bill.left > 0 ? 'LEFT TO PAY' : bill.left < 0 ? 'PAID AHEAD' : 'ALL PAID'}
        </Text>
        <Text variant="stat" color="on-tint">
          {m(Math.abs(bill.left))}
        </Text>
      </Tile>
      {bill.terms.map((t) => (
        <ListTile key={`${t.session}:${t.term}`} index={2} title={`${termName(t.term)}, ${t.session}`}>
          {t.left <= 0 ? <Chip status="success" label="Paid" /> : <Chip status="warning" label={`${m(t.left)} left`} />}
          {t.items.map((i) => line(i.name, m(i.amount)))}
          {line('Total', m(t.total), true)}
          {line('Paid', m(t.paid))}
        </ListTile>
      ))}
      {!!bill.how_to_pay && (
        <ListTile index={3} title="How to pay the school">
          <Text variant="callout" selectable>
            {bill.how_to_pay}
          </Text>
        </ListTile>
      )}
      {bill.payments.length > 0 && (
        <ListTile index={4} title="Receipts">
          {bill.payments.map((p) => (
            <TileRow
              key={p.id}
              icon={p.kind === 'discount' ? 'pricetag-outline' : 'receipt-outline'}
              title={`${m(p.amount)}${p.kind === 'discount' ? ' discount' : ''}`}
              meta={[`Receipt ${p.receipt_no}`, dayLabel(`${p.paid_on}T12:00:00`), p.method ? METHODS[p.method] : null, p.voided ? `Cancelled: ${p.void_reason}` : p.reference].filter(Boolean).join(' · ')}
              trailing={p.voided ? <Chip label="Cancelled" /> : undefined}
            />
          ))}
        </ListTile>
      )}
    </>
  );
}

const useStyles = makeStyles((t) => ({ line: { flexDirection: 'row', gap: t.space[3], alignItems: 'baseline' } }));
