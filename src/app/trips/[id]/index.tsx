import { router, useLocalSearchParams } from 'expo-router';
import { TripDetails } from '../../../screens';
import { useData } from '../../../state';
import { Button, Empty, Panel } from '../../../ui';

export default function TripPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useData();
  const trip = data.trips.find((row) => row.id === id);
  if (trip) return <TripDetails trip={trip} />;
  return <Panel><Empty icon="navigate-outline" title="行程未找到"
    action={<Button label="返回用车首页" onPress={() => router.replace('/')} />} /></Panel>;
}
