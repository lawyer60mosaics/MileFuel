import { router, useLocalSearchParams } from 'expo-router';
import { VehicleForm } from '../../forms';
import { useData } from '../../state';
import { Button, Empty, Panel } from '../../ui';

export default function VehicleDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useData();
  const vehicle = data.vehicles.find((item) => item.id === id);
  if (vehicle) return <VehicleForm key={id} original={vehicle} />;
  return <Panel><Empty icon="car-outline" title="车辆档案未找到"
    action={<Button label="返回车辆档案" onPress={() => router.replace('/vehicles')} />} /></Panel>;
}
