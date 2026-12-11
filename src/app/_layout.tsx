import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DataProvider } from '../state';
import { Shell } from '../ui';

export default function Layout() {
  return <SafeAreaProvider><StatusBar style="dark" /><DataProvider><Shell /></DataProvider></SafeAreaProvider>;
}
