import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Palette } from '@/constants/theme';

type DatePickerProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minimumDate?: string;
};

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function formatDateKey(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function DatePicker({ label, value, onChange, minimumDate }: DatePickerProps) {
  const [visible, setVisible] = useState(false);
  const [displayMonth, setDisplayMonth] = useState(() => {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day || 1);
  });

  const year = displayMonth.getFullYear();
  const month = displayMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const monthLabel = displayMonth.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const openCalendar = () => {
    const [selectedYear, selectedMonth, selectedDay] = value.split('-').map(Number);
    setDisplayMonth(new Date(selectedYear, selectedMonth - 1, selectedDay || 1));
    setVisible(true);
  };

  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={openCalendar}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDateKey(value)}. Open calendar`}
        style={styles.dateButton}
      >
        <CalendarDays color={Palette.leafDeep} size={17} />
        <Text style={styles.dateText}>{formatDateKey(value)}</Text>
      </Pressable>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.calendar}>
            <View style={styles.calendarHeader}>
              <Pressable
                onPress={() => setDisplayMonth(new Date(year, month - 1, 1))}
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                style={styles.monthButton}
              >
                <ChevronLeft color={Palette.ink} size={19} />
              </Pressable>
              <Text style={styles.monthLabel}>{monthLabel}</Text>
              <Pressable
                onPress={() => setDisplayMonth(new Date(year, month + 1, 1))}
                accessibilityRole="button"
                accessibilityLabel="Next month"
                style={styles.monthButton}
              >
                <ChevronRight color={Palette.ink} size={19} />
              </Pressable>
            </View>

            <View style={styles.grid}>
              {WEEKDAYS.map((day, index) => (
                <View key={`${day}-${index}`} style={styles.cell}>
                  <Text style={styles.weekday}>{day}</Text>
                </View>
              ))}
              {cells.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={styles.cell} />;
                }

                const dateKey = toDateKey(new Date(year, month, day));
                const selected = dateKey === value;
                const disabled = Boolean(minimumDate && dateKey < minimumDate);
                return (
                  <View key={dateKey} style={styles.cell}>
                    <Pressable
                      onPress={() => {
                        onChange(dateKey);
                        setVisible(false);
                      }}
                      disabled={disabled}
                      accessibilityRole="button"
                      accessibilityLabel={formatDateKey(dateKey)}
                      accessibilityState={{ selected, disabled }}
                      style={[
                        styles.dayButton,
                        selected && styles.selectedDay,
                        disabled && styles.disabledDay,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          selected && styles.selectedDayText,
                          disabled && styles.disabledDayText,
                        ]}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>

            <Pressable
              onPress={() => setVisible(false)}
              style={styles.closeButton}
              accessibilityRole="button"
            >
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  label: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 13,
    marginBottom: 7,
  },
  dateButton: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    backgroundColor: '#FFFEFA',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  dateText: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(25, 20, 19, 0.52)',
    padding: 18,
  },
  calendar: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Palette.paperCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Palette.line,
    padding: 17,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: Palette.paperInset,
  },
  monthLabel: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.2857%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    color: Palette.muted,
    fontSize: 10,
    fontWeight: '700',
  },
  dayButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  selectedDay: {
    backgroundColor: Palette.leafDeep,
  },
  disabledDay: {
    opacity: 0.35,
  },
  dayText: {
    color: Palette.ink,
    fontSize: 11,
  },
  selectedDayText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  disabledDayText: {
    color: Palette.muted,
  },
  closeButton: {
    alignSelf: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 8,
  },
  closeText: {
    color: Palette.leafDeep,
    fontSize: 11,
    fontWeight: '700',
  },
});
