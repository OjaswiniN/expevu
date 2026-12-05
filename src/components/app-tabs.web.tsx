
import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
} from 'expo-router/ui';

import {
  Pressable,
  View,
  Text,
  StyleSheet,
} from 'react-native';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />

      <TabList style={styles.tabList}>
        <TabTrigger name="home" href="/" asChild>
          <Pressable style={styles.tab}>
            <Text>Home</Text>
          </Pressable>
        </TabTrigger>

        <TabTrigger name="explore" href="/explore" asChild>
          <Pressable style={styles.tab}>
            <Text>Explore</Text>
          </Pressable>
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabList: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
    padding: 16,
    backgroundColor: '#FFFFFF',
  },
  tab: {
    padding: 10,
  },
});

