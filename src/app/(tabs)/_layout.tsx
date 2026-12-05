
import { Tabs } from 'expo-router';
import { History, House, Wallet } from 'lucide-react-native';
import { Palette } from '@/constants/theme';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Palette.cherry,
        tabBarInactiveTintColor: Palette.muted,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
        tabBarStyle: {
          backgroundColor: Palette.paper,
          borderTopColor: Palette.line,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color }) => (
            <House
              color={color}
              size={21}
              strokeWidth={2.2}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="accounts"
        options={{
          title: 'Accounts',
          tabBarIcon: ({ color }) => (
            <Wallet
              color={color}
              size={21}
              strokeWidth={2.2}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="explore"
        options={{
          title: 'Activity',
          tabBarIcon: ({ color }) => (
            <History
              color={color}
              size={21}
              strokeWidth={2.2}
            />
          ),
        }}
      />
    </Tabs>
  );
}
