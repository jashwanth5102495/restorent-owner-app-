import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api, getAccessToken, getApiBaseUrl } from '../config/api';
import { DatePickerModal } from '../components/DatePickerModal';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getMonthRange(year: number, monthIndex: number): { from: string; to: string; days: number; label: string } {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const mm = String(monthIndex + 1).padStart(2, '0');
  const ddLast = String(lastDay).padStart(2, '0');
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${ddLast}`,
    days: lastDay,
    label: `${MONTH_SHORT[monthIndex]} ${year} (${lastDay}d)`,
  };
}

function countDaysInclusive(fromDate: string, toDate: string): number {
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 1;
  const diff = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1;
  return Math.max(1, diff);
}

function fmtMoney(n: unknown): string {
  return Number(n || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function ReportsScreen() {
  const todayStr = toLocalDateStr(new Date());
  const [fromDate, setFromDate] = useState(todayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [activePreset, setActivePreset] = useState<string>('TODAY');
  const [pickerTarget, setPickerTarget] = useState<'FROM' | 'TO' | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [report, setReport] = useState<any | null>(null);

  // Recent 6 full months for 1-tap full monthly report (28/29/30/31 days)
  const monthOptions = useMemo(() => {
    const now = new Date();
    const list: Array<{ key: string; from: string; to: string; days: number; label: string }> = [];
    for (let i = 0; i < 6; i++) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const r = getMonthRange(dt.getFullYear(), dt.getMonth());
      list.push({ key: `M-${dt.getFullYear()}-${dt.getMonth()}`, ...r });
    }
    return list;
  }, []);

  const selectedDayCount = useMemo(() => countDaysInclusive(fromDate, toDate), [fromDate, toDate]);
  const isSingleDay = fromDate === toDate;

  const loadReport = useCallback(async (f: string, t: string) => {
    if (f > t) {
      Alert.alert('Invalid Date Range', 'From Date cannot be after To Date.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/notifications/owner/custom-report`, {
        params: { fromDate: f, toDate: t, _t: Date.now() },
        headers: { 'Cache-Control': 'no-cache' },
      });
      setReport(res.data?.data || null);
    } catch (err: any) {
      Alert.alert('Report Error', err?.response?.data?.message || 'Failed to load custom report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(todayStr, todayStr);
  }, [loadReport, todayStr]);

  const applyRange = (f: string, t: string, presetKey: string) => {
    setFromDate(f);
    setToDate(t);
    setActivePreset(presetKey);
    loadReport(f, t);
  };

  const applyPreset = (preset: 'TODAY' | 'YESTERDAY' | '7D' | '30D' | 'THIS_MONTH') => {
    const now = new Date();
    let f = todayStr;
    let t = todayStr;

    if (preset === 'YESTERDAY') {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      f = toLocalDateStr(y);
      t = f;
    } else if (preset === '7D') {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      f = toLocalDateStr(s);
    } else if (preset === '30D') {
      const s = new Date(now);
      s.setDate(s.getDate() - 29);
      f = toLocalDateStr(s);
    } else if (preset === 'THIS_MONTH') {
      const mr = getMonthRange(now.getFullYear(), now.getMonth());
      f = mr.from;
      t = mr.to;
    }

    applyRange(f, t, preset);
  };

  const handleDownloadPdf = async () => {
    if (fromDate > toDate) {
      Alert.alert('Invalid Date Range', 'From Date cannot be after To Date.');
      return;
    }

    setDownloading(true);
    try {
      const token = getAccessToken();
      const baseUrl = getApiBaseUrl();
      const stamp = Date.now();
      const pdfUrl =
        `${baseUrl}/notifications/owner/custom-report/pdf` +
        `?fromDate=${encodeURIComponent(fromDate)}` +
        `&toDate=${encodeURIComponent(toDate)}` +
        `&_t=${stamp}`;

      const baseName =
        fromDate === toDate
          ? `RestoPilot-Daily-${fromDate}`
          : `RestoPilot-Report-${fromDate}-to-${toDate}`;
      const downloadName = `${baseName}.pdf`;
      // Unique cache filename prevents Android/iOS cache from re-opening an older PDF for same dates
      const cacheFileName = `${baseName}-${String(stamp).slice(-5)}.pdf`;

      if (Platform.OS === 'web') {
        const resp = await fetch(pdfUrl, {
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) throw new Error('Failed to download PDF report');
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = downloadName;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }

      const destFile = new File(Paths.cache, cacheFileName);
      if (destFile.exists) {
        try {
          destFile.delete();
        } catch {}
      }

      const downloaded = await File.downloadFileAsync(pdfUrl, destFile, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Cache-Control': 'no-cache',
        },
        idempotent: true,
      });

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(downloaded.uri, {
          mimeType: 'application/pdf',
          dialogTitle: `Save or Share ${downloadName}`,
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('PDF Downloaded', `Saved to: ${downloaded.uri}`);
      }
    } catch (err: any) {
      Alert.alert('Download Failed', err?.message || 'Unable to download PDF report.');
    } finally {
      setDownloading(false);
    }
  };

  const sales = report?.sales || {};
  const drinks = report?.drinks || {};
  const topDishes = report?.topDishes || [];
  const dailyBreakdown: any[] = report?.dailyBreakdown || [];

  const totalSales = Number(sales.totalSales || 0);
  const foodSales = Number(sales.foodSales ?? Math.max(0, totalSales - Number(sales.drinksSales || 0)));
  const drinksSales = Number(sales.drinksSales ?? drinks.totalDrinksRevenue ?? 0);
  const foodShare = totalSales > 0 ? (foodSales / totalSales) * 100 : 0;
  const drinksShare = totalSales > 0 ? (drinksSales / totalSales) * 100 : 0;

  const maxDailySales = useMemo(() => {
    return Math.max(1, ...dailyBreakdown.map((d) => Number(d.totalSales || 0)));
  }, [dailyBreakdown]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Visual Sales & Month Reports</Text>
      <Text style={styles.pageSub}>
        Single-day gives 1 detailed page • Multi-day / Full month gives Overall Graph + 1 page per day
      </Text>

      {/* Date & Month Range Card */}
      <View style={styles.card}>
        <Text style={styles.miniGroupTitle}>Quick Ranges</Text>
        <View style={styles.presetsRow}>
          {[
            { id: 'TODAY', label: 'Today (1d)' },
            { id: 'YESTERDAY', label: 'Yesterday (1d)' },
            { id: '7D', label: '7 Days' },
            { id: '30D', label: '30 Days' },
            { id: 'THIS_MONTH', label: 'Full Month' },
          ].map((p) => {
            const active = activePreset === p.id;
            return (
              <TouchableOpacity
                key={p.id}
                onPress={() => applyPreset(p.id as any)}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text style={[styles.presetText, active && styles.presetTextActive]}>{p.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.miniGroupTitle}>Full Month Selector (Per-Day Pages)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {monthOptions.map((m) => {
              const active = activePreset === m.key || (fromDate === m.from && toDate === m.to);
              return (
                <TouchableOpacity
                  key={m.key}
                  onPress={() => applyRange(m.from, m.to, m.key)}
                  style={[styles.monthChip, active && styles.monthChipActive]}
                >
                  <Ionicons
                    name="calendar-clear-outline"
                    size={13}
                    color={active ? '#FFFFFF' : '#0F766E'}
                  />
                  <Text style={[styles.monthChipText, active && styles.monthChipTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.dateRow}>
          <TouchableOpacity onPress={() => setPickerTarget('FROM')} style={styles.dateBox}>
            <Text style={styles.dateLabel}>From Date</Text>
            <View style={styles.dateValRow}>
              <Ionicons name="calendar-outline" size={16} color="#EA580C" />
              <Text style={styles.dateVal}>{fromDate}</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setPickerTarget('TO')} style={styles.dateBox}>
            <Text style={styles.dateLabel}>To Date</Text>
            <View style={styles.dateValRow}>
              <Ionicons name="calendar-outline" size={16} color="#EA580C" />
              <Text style={styles.dateVal}>{toDate}</Text>
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.pdfHintBanner}>
          <Ionicons name="document-text-outline" size={16} color="#0F766E" />
          <Text style={styles.pdfHintText}>
            {isSingleDay
              ? `Single-Day Visual PDF (1 Page for ${fromDate})`
              : `${selectedDayCount}-Day Visual PDF: Page 1 Overall Graph + ${selectedDayCount} Daily Pages`}
          </Text>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity
            onPress={() => loadReport(fromDate, toDate)}
            disabled={loading}
            style={[styles.btnOutline, loading && { opacity: 0.6 }]}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#EA580C" />
            ) : (
              <>
                <Ionicons name="analytics-outline" size={17} color="#EA580C" />
                <Text style={styles.btnOutlineText}>Refresh</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleDownloadPdf}
            disabled={downloading}
            style={[styles.btnPrimary, downloading && { opacity: 0.6 }]}
          >
            {downloading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="download-outline" size={17} color="#FFFFFF" />
                <Text style={styles.btnPrimaryText}>
                  {isSingleDay ? 'Download 1-Day PDF' : `Download ${1 + selectedDayCount}-Page PDF`}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Report Results */}
      {report && (
        <>
          <View style={styles.summaryCard}>
            <View style={styles.summaryTopRow}>
              <Text style={styles.summaryRange}>
                {report.fromDate} → {report.toDate} ({report.totalDays || selectedDayCount}d)
              </Text>
              <View style={styles.successPill}>
                <Text style={styles.successPillText}>
                  {Number(sales.completionRate || 100).toFixed(0)}% Completed
                </Text>
              </View>
            </View>
            <Text style={styles.summaryTotal}>₹{fmtMoney(totalSales)}</Text>
            <Text style={styles.summaryMeta}>
              {sales.totalOrders || 0} Total Orders • Avg Order ₹{fmtMoney(sales.avgOrderValue || 0)}
            </Text>

            {/* Food vs Drinks Progress Bar */}
            <View style={styles.splitBarWrap}>
              <View style={styles.splitLabels}>
                <Text style={styles.splitFoodTxt}>Food {foodShare.toFixed(1)}%</Text>
                <Text style={styles.splitDrinksTxt}>Drinks {drinksShare.toFixed(1)}%</Text>
              </View>
              <View style={styles.splitTrack}>
                <View style={[styles.splitFillFood, { width: `${Math.max(0, Math.min(100, foodShare))}%` }]} />
                <View style={[styles.splitFillDrinks, { width: `${Math.max(0, Math.min(100, drinksShare))}%` }]} />
              </View>
            </View>

            <View style={styles.payBreakdown}>
              <Text style={styles.payCell}>Cash: ₹{fmtMoney(sales.cash)}</Text>
              <Text style={styles.payCell}>UPI: ₹{fmtMoney(sales.upi)}</Text>
              <Text style={styles.payCell}>Card: ₹{fmtMoney(sales.card)}</Text>
              <Text style={styles.payCell}>Online: ₹{fmtMoney(sales.onlinePayment)}</Text>
              <Text style={styles.payCell}>GST: ₹{fmtMoney(sales.totalTaxes)}</Text>
              <Text style={styles.payCell}>Discount: ₹{fmtMoney(sales.totalDiscounts)}</Text>
            </View>
          </View>

          {/* Food & Drinks Dual Cards */}
          <View style={styles.splitCardsRow}>
            <View style={[styles.halfCard, { borderLeftColor: '#EA580C', borderLeftWidth: 4 }]}>
              <Text style={styles.halfCardLabel}>Food Sales</Text>
              <Text style={styles.halfCardValue}>₹{fmtMoney(foodSales)}</Text>
              <Text style={styles.halfCardSub}>{foodShare.toFixed(1)}% of revenue</Text>
            </View>
            <View style={[styles.halfCard, { borderLeftColor: '#2563EB', borderLeftWidth: 4 }]}>
              <Text style={styles.halfCardLabel}>Drinks Sales</Text>
              <Text style={styles.halfCardValue}>₹{fmtMoney(drinksSales)}</Text>
              <Text style={styles.halfCardSub}>
                {drinks.totalSoldUnits || 0} units • Profit ₹{fmtMoney(drinks.totalDrinksProfit)}
              </Text>
            </View>
          </View>

          {/* Overall Bar Chart Preview for Multi-Day Ranges */}
          {dailyBreakdown.length > 1 && (
            <View style={styles.card}>
              <View style={styles.chartHeader}>
                <Text style={styles.sectionTitle}>Daily Sales Graph (Food + Drinks)</Text>
                <View style={styles.legendRow}>
                  <View style={styles.legItem}>
                    <View style={[styles.legDot, { backgroundColor: '#FB923C' }]} />
                    <Text style={styles.legTxt}>Food</Text>
                  </View>
                  <View style={styles.legItem}>
                    <View style={[styles.legDot, { backgroundColor: '#3B82F6' }]} />
                    <Text style={styles.legTxt}>Drinks</Text>
                  </View>
                </View>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.barChartContainer}>
                  {dailyBreakdown.map((day: any) => {
                    const fVal = Number(day.foodSales || 0);
                    const dVal = Number(day.drinksSales || 0);
                    const fH = Math.round((fVal / maxDailySales) * 86);
                    const dH = Math.round((dVal / maxDailySales) * 86);
                    return (
                      <View key={day.date} style={styles.barCol}>
                        <View style={styles.barTrack}>
                          {dH > 0 && <View style={[styles.barDrinks, { height: Math.max(2, dH) }]} />}
                          {fH > 0 && <View style={[styles.barFood, { height: Math.max(2, fH) }]} />}
                          {fH === 0 && dH === 0 && <View style={styles.barEmpty} />}
                        </View>
                        <Text style={styles.barDateLabel}>{day.date.slice(8)}</Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          )}

          {/* Day-by-Day Food & Drinks Breakdown */}
          {dailyBreakdown.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Every Day Food & Drinks Sales ({dailyBreakdown.length} {dailyBreakdown.length === 1 ? 'Day' : 'Days'})
              </Text>
              {dailyBreakdown.map((day: any) => (
                <View key={day.date} style={styles.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {day.displayDate || day.date} {day.weekday ? `(${day.weekday.slice(0, 3)})` : ''}
                    </Text>
                    <Text style={styles.rowSub}>
                      {day.ordersCount} orders • Food ₹{fmtMoney(day.foodSales)} • Drinks ₹{fmtMoney(day.drinksSales)}
                    </Text>
                  </View>
                  <Text style={styles.rowAmount}>₹{fmtMoney(day.totalSales)}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Top Selling Food & Drinks Items */}
          {topDishes.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Top Selling Items (Food & Drinks)</Text>
              {topDishes.map((d: any, idx: number) => {
                const isDrink = d.type === 'DRINK';
                return (
                  <View key={`${d.name}-${idx}`} style={styles.listRow}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={[styles.typeBadge, { backgroundColor: isDrink ? '#DBEAFE' : '#FFEDD5' }]}>
                          <Text style={[styles.typeBadgeText, { color: isDrink ? '#1D4ED8' : '#C2410C' }]}>
                            {isDrink ? 'DRINK' : 'FOOD'}
                          </Text>
                        </View>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                          {idx + 1}. {d.name}
                        </Text>
                      </View>
                      <Text style={styles.rowSub}>
                        {d.qty} sold {d.category ? `• ${d.category}` : ''}
                      </Text>
                    </View>
                    <Text style={styles.rowAmount}>₹{fmtMoney(d.revenue)}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </>
      )}

      <DatePickerModal
        visible={pickerTarget !== null}
        title={pickerTarget === 'FROM' ? 'Select From Date' : 'Select To Date'}
        value={pickerTarget === 'FROM' ? fromDate : toDate}
        onSelect={(d) => {
          setActivePreset('CUSTOM');
          if (pickerTarget === 'FROM') {
            const nextTo = d > toDate ? d : toDate;
            setFromDate(d);
            setToDate(nextTo);
            loadReport(d, nextTo);
          } else if (pickerTarget === 'TO') {
            const nextFrom = d < fromDate ? d : fromDate;
            setFromDate(nextFrom);
            setToDate(d);
            loadReport(nextFrom, d);
          }
        }}
        onClose={() => setPickerTarget(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  pageTitle: { fontSize: 20, fontWeight: '800', color: '#111827' },
  pageSub: { fontSize: 12, color: '#6B7280', marginTop: -8 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E5E7EB' },
  miniGroupTitle: { fontSize: 11, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', marginBottom: 6 },
  presetsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  presetChip: { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  presetChipActive: { backgroundColor: '#EA580C' },
  presetText: { fontSize: 11.5, fontWeight: '600', color: '#374151' },
  presetTextActive: { color: '#FFFFFF' },
  monthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  monthChipActive: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  monthChipText: { fontSize: 11.5, fontWeight: '700', color: '#0F766E' },
  monthChipTextActive: { color: '#FFFFFF' },
  dateRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  dateBox: {
    flex: 1,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 10,
  },
  dateLabel: { fontSize: 11, color: '#6B7280', fontWeight: '600' },
  dateValRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dateVal: { fontSize: 14, fontWeight: '700', color: '#111827' },
  pdfHintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0FDFA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 10,
  },
  pdfHintText: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#0F766E' },
  actionRow: { flexDirection: 'row', gap: 10 },
  btnOutline: {
    flex: 0.9,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#EA580C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnOutlineText: { color: '#EA580C', fontWeight: '700', fontSize: 13 },
  btnPrimary: {
    flex: 1.4,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EA580C',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  btnPrimaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  summaryCard: {
    backgroundColor: '#0D2B31',
    borderRadius: 16,
    padding: 16,
  },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  summaryRange: { color: '#94A3B8', fontSize: 11.5, fontWeight: '700' },
  successPill: { backgroundColor: '#134E4A', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  successPillText: { color: '#5EEAD4', fontSize: 10.5, fontWeight: '700' },
  summaryTotal: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', marginTop: 4 },
  summaryMeta: { color: '#CBD5E1', fontSize: 12, marginTop: 4 },
  splitBarWrap: { marginTop: 12 },
  splitLabels: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  splitFoodTxt: { color: '#FDBA74', fontSize: 11, fontWeight: '700' },
  splitDrinksTxt: { color: '#93C5FD', fontSize: 11, fontWeight: '700' },
  splitTrack: { flexDirection: 'row', height: 7, borderRadius: 99, overflow: 'hidden', backgroundColor: '#1E293B' },
  splitFillFood: { backgroundColor: '#F97316' },
  splitFillDrinks: { backgroundColor: '#3B82F6' },
  payBreakdown: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1E4E56',
  },
  payCell: { width: '47%', color: '#E2E8F0', fontSize: 12, fontWeight: '600' },
  splitCardsRow: { flexDirection: 'row', gap: 10 },
  halfCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  halfCardLabel: { fontSize: 11.5, color: '#6B7280', fontWeight: '700' },
  halfCardValue: { fontSize: 16.5, fontWeight: '800', color: '#111827', marginTop: 3 },
  halfCardSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  legendRow: { flexDirection: 'row', gap: 10 },
  legItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legDot: { width: 8, height: 8, borderRadius: 2 },
  legTxt: { fontSize: 11, color: '#475569', fontWeight: '600' },
  barChartContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 114,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
  },
  barCol: { alignItems: 'center', width: 20 },
  barTrack: { height: 88, justifyContent: 'flex-end', alignItems: 'center', width: 14 },
  barFood: { width: 12, backgroundColor: '#FB923C', borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  barDrinks: { width: 12, backgroundColor: '#3B82F6', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  barEmpty: { width: 12, height: 2, backgroundColor: '#E2E8F0', borderRadius: 1 },
  barDateLabel: { fontSize: 9.5, color: '#64748B', fontWeight: '600', marginTop: 4 },
  sectionTitle: { fontSize: 14.5, fontWeight: '700', color: '#111827', marginBottom: 8 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  rowTitle: { fontSize: 13.5, fontWeight: '700', color: '#111827' },
  rowSub: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
  rowAmount: { fontSize: 13.5, fontWeight: '800', color: '#111827' },
  typeBadge: { paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 4 },
  typeBadgeText: { fontSize: 9, fontWeight: '800' },
});
