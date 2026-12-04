import { colors } from '@/constants/AppColors';
import { getAllSettings, listVehicles, saveSetting } from '@/database/services';
import {
  activityKey, cleanActivityName, profileActivities, WORK_ACTIVITIES_KEY, WORK_ACTIVITY_CATALOG,
} from '@/utils/workActivities';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function WorkActivitiesCard() {
  const [selected, setSelected] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'saving' | 'failed'>('loading');
  const latestRead = useRef(0);

  const load = useCallback(() => {
    const request = ++latestRead.current;
    setStatus('loading');
    setCustom('');
    Promise.all([getAllSettings(), listVehicles()]).then(([settings, vehicles]) => {
      const names = profileActivities(settings[WORK_ACTIVITIES_KEY], vehicles);
      if (request === latestRead.current) {
        setSelected(names);
        setStatus('ready');
      }
    }).catch(() => { if (request === latestRead.current) setStatus('failed'); });
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    return () => { latestRead.current++; };
  }, [load]));

  const keys = new Set(selected.map(activityKey));
  const catalogKeys = new Set(WORK_ACTIVITY_CATALOG.map(activityKey));
  const choices = [...WORK_ACTIVITY_CATALOG, ...selected.filter((name) => !catalogKeys.has(activityKey(name)))];
  const toggle = (name: string) => {
    const key = activityKey(name);
    setSelected((previous) => previous.some((item) => activityKey(item) === key)
      ? previous.filter((item) => activityKey(item) !== key) : [...previous, name]);
  };

  const save = async () => {
    if (status !== 'ready') return;
    const name = cleanActivityName(custom);
    const next = name && !keys.has(activityKey(name)) ? [...selected, name] : selected;
    setStatus('saving');
    try {
      await saveSetting(WORK_ACTIVITIES_KEY, JSON.stringify(next));
      setSelected(next);
      setCustom('');
      Alert.alert('Atividades salvas');
    } catch {
      Alert.alert('Erro', 'Não foi possível salvar as atividades. Tente novamente.');
    } finally {
      setStatus('ready');
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Atividades profissionais</Text>
      {status === 'loading' ? <Text style={styles.label}>Carregando atividades…</Text>
        : status === 'failed' ? (
          <TouchableOpacity accessibilityRole="button" onPress={load}>
            <Text style={styles.label}>Falha ao ler as atividades. Tentar novamente</Text>
          </TouchableOpacity>
        ) : (
          <>
            <Text style={styles.label}>Selecione as atividades que você exerce.</Text>
            {choices.map((item) => {
              const checked = keys.has(activityKey(item));
              return (
                <TouchableOpacity key={activityKey(item)} accessibilityRole="checkbox"
                  accessibilityState={{ checked }} disabled={status === 'saving'}
                  style={styles.choice} onPress={() => toggle(item)}>
                  <Ionicons name={checked ? 'checkbox' : 'square-outline'} color={colors.primary} size={22} />
                  <Text style={styles.label}>{item}</Text>
                </TouchableOpacity>
              );
            })}
            <TextInput value={custom} onChangeText={setCustom} editable={status === 'ready'}
              accessibilityLabel="Outra atividade profissional" placeholder="Outra atividade profissional"
              placeholderTextColor={colors.muted} style={styles.input} />
            <TouchableOpacity accessibilityRole="button" disabled={status === 'saving'} onPress={save}>
              <Text style={styles.action}>{status === 'saving' ? 'Salvando…' : 'Salvar atividades'}</Text>
            </TouchableOpacity>
          </>
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 12, padding: 18, marginBottom: 16, gap: 8 },
  title: { color: colors.text, fontSize: 17, fontWeight: 'bold' },
  label: { color: colors.text, flexShrink: 1 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  input: { backgroundColor: colors.inputBackground, color: colors.text, borderRadius: 8, padding: 12 },
  action: { color: colors.primary, fontWeight: 'bold', paddingVertical: 12 },
});
