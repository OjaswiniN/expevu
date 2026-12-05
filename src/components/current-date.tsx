
import { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react-native';
import { useReducedMotion } from 'react-native-reanimated';
import {
  Animated,
  AppState,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Palette } from '@/constants/theme';

const INDIA_TIMEZONE = 'Asia/Kolkata';
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function formatDate(date: Date) {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIMEZONE,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(date);

  const day = Number(parts.find(p => p.type === 'day')?.value);
  const month = parts.find(p => p.type === 'month')?.value ?? '';
  const year = parts.find(p => p.type === 'year')?.value ?? '';

  const suffix =
    day >= 11 && day <= 13
      ? 'th'
      : day % 10 === 1
        ? 'st'
        : day % 10 === 2
          ? 'nd'
          : day % 10 === 3
            ? 'rd'
            : 'th';

  return `${day}${suffix} ${month} ${year}`;
}

function getMillisecondsUntilIndianMidnight() {
  const now = Date.now();

  // Convert current time to Indian Standard Time.
  const indiaTime = new Date(now + INDIA_OFFSET_MS);

  // Find the next midnight in the Indian calendar.
  const nextMidnight = Date.UTC(
    indiaTime.getUTCFullYear(),
    indiaTime.getUTCMonth(),
    indiaTime.getUTCDate() + 1
  ) - INDIA_OFFSET_MS;

  return Math.max(1000, nextMidnight - now + 100);
}

export default function CurrentDate() {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const reduceMotion = useReducedMotion();

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const formattedDate = formatDate(currentDate);
  const previousDate = useRef(formattedDate);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    function updateDate() {
      setCurrentDate(new Date());

      timer = setTimeout(
        updateDate,
        getMillisecondsUntilIndianMidnight()
      );
    }

    updateDate();

    const subscription = AppState.addEventListener(
      'change',
      state => {
        if (state === 'active') {
          clearTimeout(timer);
          updateDate();
        }
      }
    );

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (previousDate.current === formattedDate) {
      return;
    }

    previousDate.current = formattedDate;
    if (reduceMotion) {
      return;
    }

    fadeAnim.setValue(0);
    slideAnim.setValue(8);

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 650,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 650,
        useNativeDriver: true,
      }),
    ]).start();
  }, [formattedDate, fadeAnim, slideAnim, reduceMotion]);

  return (
    <Animated.View
      style={[
        styles.dateBox,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <View style={styles.calendarIcon}>
        <CalendarDays
          color={Palette.cherry}
          size={17}
          strokeWidth={2}
        />
      </View>

      <Text style={styles.dateText}>
        {formattedDate}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: Palette.paperCard,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 11,
  },

  calendarIcon: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: Palette.cherryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },

  dateText: {
    fontSize: 13,
    fontWeight: '700',
    color: Palette.ink,
    letterSpacing: -0.3,
  },
});
