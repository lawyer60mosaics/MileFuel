import { router, useLocalSearchParams } from 'expo-router';
import { ExpenseForm, PointForm, TripInfoForm, tripRoute } from '../../../forms';
import { useData } from '../../../state';
import { Button, Empty, Panel } from '../../../ui';

export default function TripEdit() {
  const { id, step, expenseId } = useLocalSearchParams<{ id: string; step?: string; expenseId?: string }>();
  const { data } = useData();
  const trip = data.trips.find((row) => row.id === id);
  if (!trip) return <Panel><Empty icon="navigate-outline" title="行程未找到"
    action={<Button label="返回用车首页" onPress={() => router.replace('/')} />} /></Panel>;
  if (step === 'fee') {
    const expense = trip.expenses.find((row) => row.id === expenseId);
    if (expenseId && !expense) return <Panel><Empty icon="receipt-outline" title="费用记录未找到"
      action={<Button label="返回行程" onPress={() => router.replace(tripRoute(trip.id))} />} /></Panel>;
    return <ExpenseForm key={expenseId || 'new'} trip={trip} original={expense} />;
  }
  if (step === 'info') return <TripInfoForm trip={trip} />;
  return <PointForm key={step || 'finish'} trip={trip} ending={step !== 'start'} />;
}
