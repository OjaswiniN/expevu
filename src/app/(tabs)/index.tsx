import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartColumn,
  History,
  LayoutGrid,
  ShieldCheck,
} from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import CurrentDate from '@/components/current-date';
import {
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Palette } from '@/constants/theme';
import {
  loadAccounts,
  loadInvestments,
  loadTransactions,
  type StoredTransaction,
} from '@/lib/account-storage';
import { processDueSalaryPlans } from '@/lib/salary-schedule';

function formatAmount(amount: number) {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function isIncomingTransaction(transaction: StoredTransaction) {
  return transaction.type === 'Income' || transaction.type === 'Repayment';
}

export default function DashboardScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 850;
  const reduceMotion = useReducedMotion();
  const router = useRouter();
  const [availableBalance, setAvailableBalance] = useState(0);
  const [transactions, setTransactions] = useState<StoredTransaction[]>([]);
  const [salaryWarning, setSalaryWarning] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      processDueSalaryPlans()
        .then(() => {
          if (active) setSalaryWarning(false);
        })
        .catch((error: unknown) => {
          console.error('Could not process scheduled salary entries:', error);
          if (active) setSalaryWarning(true);
        })
        .then(() =>
          Promise.all([loadAccounts(), loadTransactions(), loadInvestments()])
        )
        .then(([accounts, savedTransactions, investments]) => {
          if (!active) return;
          setAvailableBalance(
            accounts.reduce((total, account) => total + account.balance, 0) +
              investments.reduce(
                (total, investment) => total + investment.currentValue,
                0
              )
          );
          setTransactions(savedTransactions);
        })
        .catch((error: unknown) => {
          console.error('Could not load dashboard data:', error);
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const visibleTransactions = useMemo(
    () => transactions.filter((transaction) => !transaction.voided),
    [transactions]
  );
  const monthlyTransactions = useMemo(() => {
    const now = new Date();
    const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return visibleTransactions.filter((transaction) =>
      transaction.createdAt.startsWith(monthPrefix)
    );
  }, [visibleTransactions]);
  const monthlyIncome = monthlyTransactions
    .filter((transaction) => transaction.type === 'Income')
    .reduce((total, transaction) => total + transaction.amount, 0);
  const monthlyExpenses = monthlyTransactions
    .filter((transaction) => transaction.type === 'Expense')
    .reduce((total, transaction) => total + transaction.amount, 0);
  const weeklyExpenses = useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7));

    return visibleTransactions
      .filter(
        (transaction) =>
          transaction.type === 'Expense' &&
          new Date(transaction.createdAt) >= weekStart &&
          new Date(transaction.createdAt) <= now
      )
      .reduce((total, transaction) => total + transaction.amount, 0);
  }, [visibleTransactions]);
  const recentTransactions = [...visibleTransactions]
    .sort(
      (first, second) =>
        new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
    )
    .slice(0, 3);

  return (
    <ImageBackground
      source={require('../../../assets/images/paper-grain.png')}
      resizeMode="repeat"
      imageStyle={styles.paperTexture}
      style={styles.screen}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* HEADER */}
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(260)} style={styles.header}>
            <View style={styles.brandRow}>
              <View style={styles.brandIcon}>
                <Text style={styles.brandIconText}>₹</Text>
              </View>

              <Text style={styles.brandName}>
                my<Text style={styles.brandAccent}>expense</Text>
              </Text>
            </View>

            <View style={styles.headerRight}>
              <CurrentDate />

              <Pressable
                onPress={() => router.push('/settings/profile')}
                accessibilityRole="button"
                accessibilityLabel="Open profile"
                style={styles.avatar}
              >
                <Text style={styles.avatarText}>O</Text>
              </Pressable>
            </View>
          </Animated.View>

          {/* PAGE INTRO */}
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(45).duration(280)} style={styles.pageIntro}>
            <Text style={styles.greeting}>
              YOUR FINANCIAL OVERVIEW
            </Text>
            <Text style={styles.pageTitle}>Dashboard</Text>
          </Animated.View>

          {salaryWarning ? (
            <Text style={styles.salaryWarning}>
              A scheduled salary could not be added. Check Salary settings.
            </Text>
          ) : null}

          {/* BALANCE CARD */}
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.delay(90).duration(320)} style={styles.balanceCard}>
            <View pointerEvents="none" style={styles.balanceOrb} />
            <View style={styles.balanceTop}>
              <Text style={styles.balanceLabel}>
                TOTAL BALANCE
              </Text>

              <View style={styles.balanceBadge}>
                <View style={styles.balanceBadgeDot} />
                <Text style={styles.balanceBadgeText}>
                  Investments included
                </Text>
              </View>
            </View>

            <Text style={styles.balanceAmount}>{formatAmount(availableBalance)}</Text>
            <Text style={styles.balanceNote}>
              Investment value may not be immediately available to spend.
            </Text>

            <View style={styles.balanceDivider} />

            <View style={styles.balanceBottom}>
              <View>
                <Text style={styles.balanceFootLabel}>
                  INCOME THIS MONTH
                </Text>
                <Text style={styles.balanceFootValue}>{formatAmount(monthlyIncome)}</Text>
              </View>

              <View>
                <Text style={styles.balanceFootLabel}>
                  SPENT THIS MONTH
                </Text>
                <Text style={styles.balanceFootValue}>{formatAmount(monthlyExpenses)}</Text>
              </View>

              <View>
                <Text style={styles.balanceFootLabel}>
                  REMAINING
                </Text>
                <Text style={styles.balanceFootValue}>
                  {formatAmount(monthlyIncome - monthlyExpenses)}
                </Text>
              </View>
            </View>
          </Animated.View>

          {/* MAIN CONTENT */}
          <View style={[styles.contentGrid, isWide && styles.contentGridWide]}>
            <View style={[styles.mainColumn, isWide && styles.wideColumn]}>

              {/* SPENDING ACTIVITY */}
              <View style={styles.panel}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>
                      Spending activity
                    </Text>
                    <Text style={styles.panelSubtitle}>
                      Your spending throughout the week
                    </Text>
                  </View>

                  <Text style={styles.panelValue}>{formatAmount(weeklyExpenses)}</Text>
                </View>

                {weeklyExpenses > 0 ? (
                  <View style={styles.chartSummary}>
                    <View style={styles.emptyIcon}>
                      <ChartColumn color={Palette.cherry} size={18} strokeWidth={2} />
                    </View>
                    <Text style={styles.emptyTitle}>Expenses recorded this week</Text>
                    <Text style={styles.emptyDescription}>
                      {formatAmount(weeklyExpenses)} across your saved transactions.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.emptyChart}>
                    <View style={styles.emptyIcon}>
                      <ChartColumn color={Palette.cherry} size={18} strokeWidth={2} />
                    </View>

                    <Text style={styles.emptyTitle}>No spending activity yet</Text>

                    <Text style={styles.emptyDescription}>
                      Your spending chart will appear here once you add your first expense.
                    </Text>
                  </View>
                )}

                <View style={styles.chartFooter}>
                  <View style={styles.chartLegend}>
                    <View style={styles.legendDot} />
                    <Text style={styles.chartFooterText}>
                      Daily expenses
                    </Text>
                  </View>

                  <Text style={styles.chartFooterText}>
                    This week
                  </Text>
                </View>
              </View>

              {/* RECENT TRANSACTIONS */}
              <View style={styles.panel}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>
                      Recent transactions
                    </Text>
                    <Text style={styles.panelSubtitle}>
                      Your latest financial activity
                    </Text>
                  </View>

                  <Text style={styles.viewAll}>View all →</Text>
                </View>

                {recentTransactions.length ? (
                  <View style={styles.recentList}>
                    {recentTransactions.map((transaction) => {
                      const isIncome = isIncomingTransaction(transaction);
                      return (
                        <View key={transaction.id} style={styles.recentRow}>
                          <View
                            style={[
                              styles.recentIcon,
                              isIncome && styles.recentIncomeIcon,
                            ]}
                          >
                            {isIncome ? (
                              <ArrowDownLeft color={Palette.leafDeep} size={17} />
                            ) : (
                              <ArrowUpRight color={Palette.cherry} size={17} />
                            )}
                          </View>
                          <View style={styles.recentCopy}>
                            <Text style={styles.recentTitle} numberOfLines={1}>
                              {transaction.description}
                            </Text>
                            <Text style={styles.recentDetail} numberOfLines={1}>
                              {transaction.paymentMethod === 'Other'
                                ? transaction.paymentMethodDetail || 'Other'
                                : transaction.paymentMethod}
                            </Text>
                          </View>
                          <Text
                            style={[
                              styles.recentAmount,
                              isIncome && styles.recentIncomeAmount,
                            ]}
                          >
                            {isIncome ? '+' : '−'}
                            {formatAmount(transaction.amount)}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.emptyTransactions}>
                    <View style={styles.emptyIcon}>
                      <History color={Palette.cherry} size={18} strokeWidth={2} />
                    </View>

                    <Text style={styles.emptyTitle}>Nothing to show yet</Text>

                    <Text style={styles.emptyDescription}>
                      Your income and expenses will appear here when you start recording transactions.
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* CATEGORY BREAKDOWN */}
            <View style={[styles.sideColumn, isWide && styles.sideWide]}>
              <View style={styles.panel}>
                <View style={styles.panelHeader}>
                  <View>
                    <Text style={styles.panelTitle}>
                      Spending breakdown
                    </Text>
                    <Text style={styles.panelSubtitle}>
                      By category this month
                    </Text>
                  </View>
                </View>

                <View style={styles.emptyCategory}>
                  <View style={styles.emptyIcon}>
                    <LayoutGrid
                      color={Palette.cherry}
                      size={18}
                      strokeWidth={2}
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    No categories yet
                  </Text>

                  <Text style={styles.emptyDescription}>
                    Your category-wise spending will be
                    displayed here.
                  </Text>
                </View>

                <View style={styles.categoryFooter}>
                  <Text style={styles.categoryFooterLabel}>
                    Total categorised spending
                  </Text>
                  <Text style={styles.categoryFooterAmount}>
                    ₹0
                  </Text>
                </View>
              </View>

              {/* PRIVACY CARD */}
              <View style={styles.privacyCard}>
                <View style={styles.privacyIcon}>
                  <ShieldCheck
                    color={Palette.leafDeep}
                    size={18}
                    strokeWidth={2}
                  />
                </View>

                <Text style={styles.privacyTitle}>
                  Your money. Your privacy.
                </Text>

                <Text style={styles.privacyDescription}>
                  Your financial records are designed to remain
                  stored locally on your device.
                </Text>
              </View>
            </View>
          </View>

          <Text style={styles.bottomFooter}>
            MYEXPENSE · SIMPLE. PRIVATE. YOURS.
          </Text>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Palette.paper,
  },

  paperTexture: {
    opacity: 0.65,
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
  },

  container: {
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },

  // HEADER
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 36,
  },

  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 15,
    backgroundColor: Palette.leafDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },

  brandIconText: {
    color: Palette.cherryLight,
    fontSize: 19,
    fontWeight: '600',
  },

  brandName: {
    fontSize: 29,
    color: Palette.leafDeep,
    letterSpacing: -0.7,
    fontFamily: 'Lobster_400Regular',
    textShadowColor: '#B8C69E',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },

  brandAccent: {
    color: Palette.cherry,
  },

  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },

  avatar: {
    width: 37,
    height: 37,
    borderRadius: 20,
    backgroundColor: Palette.cherryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarText: {
    color: Palette.cherryDeep,
    fontSize: 14,
    fontWeight: '700',
  },

  // PAGE INTRO
  pageIntro: {
    marginBottom: 25,
  },

  greeting: {
    color: Palette.leaf,
    fontSize: 10,
    letterSpacing: 1.8,
    fontWeight: '700',
    marginBottom: 8,
  },

  pageTitle: {
    color: Palette.ink,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -1.2,
    fontFamily: 'serif',
  },

  salaryWarning: {
    color: '#B94B4B',
    fontSize: 11,
    lineHeight: 16,
    marginTop: -12,
    marginBottom: 16,
  },

  // BALANCE CARD
  balanceCard: {
    backgroundColor: Palette.paperCard,
    padding: 27,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Palette.line,
    marginBottom: 35,
    shadowColor: '#745E47',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 2,
    overflow: 'hidden',
  },

  balanceOrb: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    right: -52,
    top: -45,
    backgroundColor: Palette.cherryLight,
    opacity: 0.72,
  },

  balanceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  balanceLabel: {
    color: Palette.leaf,
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: '700',
  },

  balanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: Palette.cherryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 20,
  },

  balanceBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 5,
    backgroundColor: Palette.cherry,
  },

  balanceBadgeText: {
    color: Palette.cherryDeep,
    fontSize: 10,
    fontWeight: '600',
  },

  balanceAmount: {
    color: Palette.ink,
    fontSize: 37,
    fontWeight: '700',
    letterSpacing: -1.3,
    marginTop: 15,
    fontFamily: 'serif',
  },

  balanceNote: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },

  balanceDivider: {
    height: 1,
    backgroundColor: Palette.line,
    marginVertical: 23,
  },

  balanceBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },

  balanceFootLabel: {
    color: Palette.muted,
    fontSize: 9,
    letterSpacing: 0.9,
    marginBottom: 8,
    fontWeight: '600',
  },

  balanceFootValue: {
    color: Palette.leafDeep,
    fontSize: 16,
    fontWeight: '600',
  },

  // MAIN CONTENT
  contentGrid: {
    gap: 18,
  },

  contentGridWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },

  mainColumn: {
    flex: 1,
    gap: 18,
    minWidth: 0,
  },

  wideColumn: {
    flex: 1.65,
  },

  sideColumn: {
    gap: 18,
  },

  sideWide: {
    flex: 1,
  },

  // PANELS
  panel: {
    backgroundColor: Palette.paperCard,
    padding: 22,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Palette.line,
  },

  panelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
    gap: 10,
  },

  panelTitle: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '700',
  },

  panelSubtitle: {
    color: Palette.muted,
    fontSize: 11,
    marginTop: 5,
  },

  panelValue: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '700',
  },

  // EMPTY STATES
  emptyChart: {
    height: 155,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
  },

  chartSummary: {
    minHeight: 155,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
  },

  emptyTransactions: {
    minHeight: 160,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 15,
  },

  recentList: {
    gap: 2,
  },

  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Palette.line,
  },

  recentIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: Palette.cherryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  recentIncomeIcon: {
    backgroundColor: Palette.leafLight,
  },

  recentCopy: {
    flex: 1,
  },

  recentTitle: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '700',
  },

  recentDetail: {
    color: Palette.muted,
    fontSize: 10,
    marginTop: 4,
  },

  recentAmount: {
    color: Palette.cherryDeep,
    fontSize: 12,
    fontWeight: '700',
  },

  recentIncomeAmount: {
    color: Palette.leafDeep,
  },

  emptyCategory: {
    minHeight: 190,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },

  emptyIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: Palette.cherryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },

  emptyTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },

  emptyDescription: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 7,
    maxWidth: 260,
  },

  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: Palette.line,
    paddingTop: 15,
    marginTop: 20,
  },

  chartLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  legendDot: {
    backgroundColor: Palette.cherry,
    height: 7,
    width: 7,
    borderRadius: 5,
  },

  chartFooterText: {
    color: Palette.muted,
    fontSize: 10,
  },

  // TRANSACTIONS
  viewAll: {
    color: Palette.cherryDeep,
    fontSize: 11,
    fontWeight: '600',
  },

  // CATEGORY BREAKDOWN
  categoryFooter: {
    borderTopWidth: 1,
    borderTopColor: Palette.line,
    paddingTop: 16,
    gap: 7,
  },

  categoryFooterLabel: {
    color: Palette.muted,
    fontSize: 10,
  },

  categoryFooterAmount: {
    color: Palette.ink,
    fontSize: 18,
    fontWeight: '700',
  },

  // PRIVACY
  privacyCard: {
    backgroundColor: Palette.leafLight,
    padding: 21,
    borderRadius: 16,
  },

  privacyIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#D5E0CF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  privacyTitle: {
    color: Palette.leafDeep,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 7,
  },

  privacyDescription: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 19,
  },

  bottomFooter: {
    textAlign: 'center',
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginTop: 35,
  },
});
