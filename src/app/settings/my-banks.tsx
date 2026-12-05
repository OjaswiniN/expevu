
import { View, Text, StyleSheet } from 'react-native';

export default function MyBanksScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>My Banks</Text>
      <Text>Screen is loading successfully.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F2F0',
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    marginBottom: 8,
  },
});




