import { SelectionModal, type FipeItem } from '@/components/selectionModal';
import Toast from '@/components/Toast';
import { colors } from '@/constants/AppColors';
import { PLATAFORMAS_TRABALHO } from '@/constants/workPlatforms';
import { useData } from '@/contexts/DataContext';
import {
  createVehicle,
  removeGarageVehicle,
  updateVehicle,
  VehicleRow,
} from '@/database/services';
import { logger } from '@/utils/logger';
import { maskMileage, maskPlate, unmaskNumeric } from '@/utils/masks';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

const COMBUSTIVEIS: FipeItem[] = [
  { codigo: 'flex', nome: 'Flex (Gasolina/Álcool)' },
  { codigo: 'gasolina', nome: 'Gasolina' },
  { codigo: 'alcool', nome: 'Álcool (Etanol)' },
  { codigo: 'diesel', nome: 'Diesel' },
  { codigo: 'gnv', nome: 'GNV (Gás Natural)' },
  { codigo: 'eletrico', nome: 'Elétrico' },
  { codigo: 'hibrido', nome: 'Híbrido' },
];

const VEHICLE_ICONS: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  carros: 'car-sport',
  motos: 'bicycle',
  caminhoes: 'bus',
};

type TipoVeiculo = 'carros' | 'motos' | 'caminhoes';
type FuncaoVeiculo = 'trabalho' | 'passeio';

interface FormState {
  vehicleType: TipoVeiculo;
  carFunction: FuncaoVeiculo;
  carModel: string;
  carPlate: string;
  carYear: string;
  carFuel: string;
  kmAtual: string;
  consumoEstimado: string;
  workPlatforms: string[];
}

const FORM_INICIAL: FormState = {
  vehicleType: 'carros',
  carFunction: 'trabalho',
  carModel: '',
  carPlate: '',
  carYear: '',
  carFuel: 'Flex (Gasolina/Álcool)',
  kmAtual: '',
  consumoEstimado: '10',
  workPlatforms: [],
};

function parsePlatforms(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // Caso tenha sido salvo como string separada por vírgula
    return raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export default function GaragemScreen() {
  const insets = useSafeAreaInsets();
  const { listaVeiculos, veiculoAtivo, mudarVeiculoAtivo, atualizarDados } = useData();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<VehicleRow | null>(null);
  const [form, setForm] = useState<FormState>(FORM_INICIAL);
  const [saving, setSaving] = useState(false);
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  // Toast State para feedback não bloqueante (FIPE Offline, etc.)
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'error' | 'warning' | 'info' | 'success'>('error');

  const showToast = useCallback((msg: string, type: 'error' | 'warning' | 'info' | 'success' = 'error') => {
    setToastMessage(msg);
    setToastType(type);
    setToastVisible(true);
  }, []);

  const confirmRemove = (vehicle: VehicleRow) => {
    const name = vehicle.car_model || vehicle.car_plate || `Veículo #${vehicle.id}`;
    Alert.alert('Excluir veículo da garagem?', `${name} sairá da lista de veículos disponíveis. As viagens e os lançamentos anteriores serão preservados.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: async () => {
        try {
          await removeGarageVehicle(vehicle.id);
          await atualizarDados();
        } catch (error) {
          Alert.alert('Exclusão indisponível', error instanceof Error ? error.message : 'Tente novamente.');
        }
      } },
    ]);
  };

  // FIPE API State
  const [marcas, setMarcas] = useState<FipeItem[]>([]);
  const [modelosDaMarca, setModelosDaMarca] = useState<FipeItem[]>([]);
  const [marcaSelecionada, setMarcaSelecionada] = useState<FipeItem | null>(null);
  const [modeloSelecionado, setModeloSelecionado] = useState<FipeItem | null>(null);
  const [showModalMarcas, setShowModalMarcas] = useState(false);
  const [showModalModelos, setShowModalModelos] = useState(false);
  const [showModalCombustivel, setShowModalCombustivel] = useState(false);
  const [modoManualVeiculo, setModoManualVeiculo] = useState(false);

  useFocusEffect(
    useCallback(() => {
      atualizarDados();
    }, [atualizarDados])
  );

  // Carrega lista de marcas FIPE conforme o tipo de veículo
  useEffect(() => {
    if (!modalVisible) return;
    if (modoManualVeiculo) return;

    let cancelled = false;
    fetch(`https://parallelum.com.br/fipe/api/v1/${form.vehicleType}/marcas`)
      .then((res) => {
        if (!res.ok) throw new Error('Falha HTTP FIPE Marcas');
        return res.json();
      })
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setMarcas(data);
        }
      })
      .catch((err) => {
        logger.warn({ context: 'Garagem.FIPE.Marcas', message: 'Erro ao buscar marcas', error: err });
        if (!cancelled) {
          showToast('Sem conexão com a internet. Verifique sua rede.');
          setModoManualVeiculo(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [modalVisible, form.vehicleType, modoManualVeiculo, showToast]);

  // Carrega modelos quando uma marca é selecionada
  useEffect(() => {
    if (!marcaSelecionada) {
      setModelosDaMarca([]);
      return;
    }
    let cancelled = false;
    setModelosDaMarca([]);
    setModeloSelecionado(null);

    fetch(`https://parallelum.com.br/fipe/api/v1/${form.vehicleType}/marcas/${marcaSelecionada.codigo}/modelos`)
      .then((res) => {
        if (!res.ok) throw new Error('Falha HTTP FIPE Modelos');
        return res.json();
      })
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.modelos)) {
          setModelosDaMarca(data.modelos);
        }
      })
      .catch((err) => {
        logger.warn({ context: 'Garagem.FIPE.Modelos', message: 'Erro ao buscar modelos', error: err });
        if (!cancelled) {
          showToast('Sem conexão com a internet. Verifique sua rede.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [marcaSelecionada, form.vehicleType, showToast]);

  const handleAlternarParaFipe = async () => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`https://parallelum.com.br/fipe/api/v1/${form.vehicleType}/marcas`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) throw new Error('Falha ao consultar API FIPE');
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setMarcas(data);
        setModoManualVeiculo(false);
        setMarcaSelecionada(null);
        setModeloSelecionado(null);
      } else {
        throw new Error('Lista de marcas vazia');
      }
    } catch (err) {
      logger.warn({ context: 'Garagem.handleAlternarParaFipe', message: 'Falha ao buscar marcas FIPE', error: err });
      showToast('Sem conexão com a internet. Verifique sua rede.');
      setModoManualVeiculo(true);
    }
  };

  const handleAbrirModalMarcas = () => {
    if (marcas.length === 0) {
      showToast('Sem conexão com a internet. Verifique sua rede.');
      return;
    }
    setShowModalMarcas(true);
  };

  const handleKmChange = (text: string) => {
    const masked = maskMileage(text);
    setForm((prev) => ({ ...prev, kmAtual: masked }));
  };

  const abrirModalNovo = () => {
    setEditingVehicle(null);
    setForm(FORM_INICIAL);
    setMarcaSelecionada(null);
    setModeloSelecionado(null);
    setModoManualVeiculo(false);
    setModalVisible(true);
  };

  const abrirModalEditar = (v: VehicleRow) => {
    setEditingVehicle(v);
    const plats = parsePlatforms(v.work_platforms);
    setForm({
      vehicleType: (v.vehicle_type as TipoVeiculo) ?? 'carros',
      carFunction: (v.car_function as FuncaoVeiculo) ?? 'trabalho',
      carModel: v.car_model ?? '',
      carPlate: v.car_plate ? maskPlate(v.car_plate) : '',
      carYear: v.car_year ?? '',
      carFuel: v.car_fuel ?? 'Flex (Gasolina/Álcool)',
      kmAtual: v.km_atual > 0 ? maskMileage(String(v.km_atual)) : '',
      consumoEstimado: v.consumo_estimado ? String(v.consumo_estimado) : '10',
      workPlatforms: plats,
    });
    // Ao editar, mantém o modelo existente no modo manual com opção de alternar para catálogo
    setModoManualVeiculo(true);
    setMarcaSelecionada(null);
    setModeloSelecionado(null);
    setModalVisible(true);
  };

  const mudarTipoVeiculo = (tipo: TipoVeiculo) => {
    setForm((prev) => ({ ...prev, vehicleType: tipo }));
    setMarcaSelecionada(null);
    setModeloSelecionado(null);
    setMarcas([]);
    setModelosDaMarca([]);
  };

  const togglePlataforma = (plat: string) => {
    setForm((prev) => {
      const exists = prev.workPlatforms.includes(plat);
      return {
        ...prev,
        workPlatforms: exists
          ? prev.workPlatforms.filter((p) => p !== plat)
          : [...prev.workPlatforms, plat],
      };
    });
  };

  const handleSalvar = async () => {
    const modeloFinal = modoManualVeiculo
      ? form.carModel.trim()
      : [marcaSelecionada?.nome, modeloSelecionado?.nome].filter(Boolean).join(' ');

    if (!modeloFinal) {
      Alert.alert('Atenção', 'Selecione a marca e o modelo do veículo ou informe-o manualmente.');
      return;
    }

    if (form.carPlate.trim().length > 0) {
      const placaValida = /^[A-Z]{3}-\d[0-9A-Z]\d{2}$/.test(form.carPlate.trim());
      if (!placaValida) {
        Alert.alert(
          'Placa Inválida',
          'A placa informada está fora do padrão (AAA-0000 ou Mercosul AAA-0A00).'
        );
        return;
      }
    }

    if (!form.carFuel) {
      Alert.alert('Atenção', 'Selecione o combustível.');
      return;
    }

    const kmNum = unmaskNumeric(form.kmAtual);
    const consumoNum = parseMoney(form.consumoEstimado, 10);
    const platformsJson = form.carFunction === 'trabalho' ? JSON.stringify(form.workPlatforms) : null;

    setSaving(true);
    try {
      if (editingVehicle) {
        await updateVehicle(editingVehicle.id, {
          vehicle_type: form.vehicleType,
          car_function: form.carFunction,
          car_model: modeloFinal,
          car_plate: form.carPlate || undefined,
          car_year: form.carYear || undefined,
          car_fuel: form.carFuel,
          km_atual: kmNum,
          consumo_estimado: consumoNum,
          work_platforms: platformsJson,
        });
      } else {
        await createVehicle({
          vehicleType: form.vehicleType,
          carFunction: form.carFunction,
          carModel: modeloFinal,
          carPlate: form.carPlate || undefined,
          carYear: form.carYear || undefined,
          carFuel: form.carFuel,
          kmAtual: kmNum,
          consumoEstimado: consumoNum,
          workPlatforms: platformsJson || undefined,
          seedUnknownHistory: true,
        });
      }
      await atualizarDados();
      setModalVisible(false);
      Alert.alert('Sucesso', editingVehicle ? 'Veículo atualizado! 🚘' : 'Veículo adicionado à garagem! 🎉');
    } catch (error) {
      logger.error({ context: 'Garagem.handleSalvar', message: 'Falha ao salvar veículo.', error });
      Alert.alert('Erro', 'Não foi possível salvar o veículo.');
    } finally {
      setSaving(false);
    }
  };

  const handleAtivar = async (v: VehicleRow) => {
    if (v.id === veiculoAtivo?.id) return;
    await mudarVeiculoAtivo(v.id);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Minha Garagem</Text>
          <Text style={styles.subtitle}>
            {listaVeiculos.length} veículo{listaVeiculos.length !== 1 ? 's' : ''} cadastrado{listaVeiculos.length !== 1 ? 's' : ''}
          </Text>
        </View>
        <TouchableOpacity style={styles.addButton} onPress={abrirModalNovo} activeOpacity={0.8}>
          <Ionicons name="add" size={24} color={colors.textOnPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, 16) + 32 }]}>
        {listaVeiculos.length === 0 && (
          <View style={styles.emptyBox}>
            <Ionicons name="car-sport-outline" size={48} color={colors.muted} />
            <Text style={styles.emptyText}>Nenhum veículo cadastrado.</Text>
            <Text style={styles.emptyHint}>Toque no "+" para adicionar.</Text>
          </View>
        )}
        {listaVeiculos.map((v) => {
          const isActive = v.id === veiculoAtivo?.id;
          const iconName = VEHICLE_ICONS[v.vehicle_type] ?? 'car-sport';
          const label = v.car_model ?? v.car_plate ?? `Veículo #${v.id}`;
          const sub = [v.car_plate, v.car_year, v.car_fuel].filter(Boolean).join(' · ');
          const platforms = parsePlatforms(v.work_platforms);

          return (
            <View key={v.id} style={[styles.card, isActive && styles.cardActive]}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.cardLeft}>
                  <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
                    <Ionicons name={iconName} size={28} color={isActive ? colors.textOnPrimary : colors.textSecondary} />
                  </View>
                  <View style={styles.cardInfo}>
                    <View style={styles.cardTitleRow}>
                      <Text style={[styles.cardName, isActive && styles.cardNameActive]} numberOfLines={1}>
                        {label}
                      </Text>
                      {isActive && (
                        <View style={styles.activeBadge}>
                          <Text style={styles.activeBadgeText}>ATIVO</Text>
                        </View>
                      )}
                    </View>
                    {sub ? <Text style={styles.cardSub} numberOfLines={1}>{sub}</Text> : null}
                    <Text style={styles.cardFuncao}>
                      {v.car_function === 'trabalho' ? '💼 Trabalho' : '🚗 Passeio'} · {v.km_atual.toLocaleString('pt-BR')} km
                    </Text>
                  </View>
                </View>
                <View style={styles.cardActions}>
                  {!isActive && (
                    <TouchableOpacity style={styles.ativarBtn} onPress={() => handleAtivar(v)} activeOpacity={0.7}>
                      <Text style={styles.ativarBtnText}>Ativar</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.editBtn} onPress={() => abrirModalEditar(v)} activeOpacity={0.7}>
                    <Ionicons name="pencil-outline" size={18} color={colors.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Excluir ${label} da garagem`}
                    style={styles.editBtn} onPress={() => confirmRemove(v)}>
                    <Ionicons name="trash-outline" size={18} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Badges de Plataformas se for veículo de trabalho */}
              {v.car_function === 'trabalho' && platforms.length > 0 && (
                <View style={styles.platformsBadgeRow}>
                  {platforms.map((plat) => (
                    <View key={plat} style={styles.platformBadge}>
                      <Text style={styles.platformBadgeText}>{plat}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Modal de Edição / Criação de Veículo */}
      <Modal visible={modalVisible} animationType="slide" transparent onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardAvoidingView}
        >
          <View style={styles.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setModalVisible(false)} />
            <View style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>{editingVehicle ? 'Editar Veículo' : 'Novo Veículo'}</Text>

              <ScrollView
                ref={scrollRef}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.sheetScrollContent}
              >
                {/* Tipo de Veículo */}
                <Text style={styles.label}>Tipo de veículo</Text>
                <View style={styles.typeRow}>
                  {(['carros', 'motos', 'caminhoes'] as TipoVeiculo[]).map((tipo) => (
                    <TouchableOpacity
                      key={tipo}
                      style={[styles.typeBtn, form.vehicleType === tipo && styles.typeBtnActive]}
                      onPress={() => mudarTipoVeiculo(tipo)}
                    >
                      <Text style={[styles.typeBtnText, form.vehicleType === tipo && styles.typeBtnTextActive]}>
                        {tipo === 'carros' ? 'Carro' : tipo === 'motos' ? 'Moto' : 'Caminhão'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Função do Veículo */}
                <Text style={styles.label}>Uso do veículo</Text>
                <View style={styles.typeRow}>
                  {(['trabalho', 'passeio'] as FuncaoVeiculo[]).map((fn) => (
                    <TouchableOpacity
                      key={fn}
                      style={[styles.typeBtn, form.carFunction === fn && styles.typeBtnActive]}
                      onPress={() => setForm((prev) => ({ ...prev, carFunction: fn }))}
                    >
                      <Text style={[styles.typeBtnText, form.carFunction === fn && styles.typeBtnTextActive]}>
                        {fn === 'trabalho' ? '💼 Trabalho / App' : '🚗 Só Passeio'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Plataformas de Trabalho dinâmicas quando for de trabalho */}
                {form.carFunction === 'trabalho' && (
                  <View style={styles.workPlatformsContainer}>
                    <View style={styles.sectionHeaderRow}>
                      <Ionicons name="briefcase-outline" size={18} color={colors.primary} />
                      <Text style={styles.sectionHeaderTitle}>Plataformas de Trabalho</Text>
                    </View>
                    <Text style={styles.sectionHeaderSubtitle}>
                      Se quiser, selecione onde você opera com este veículo.
                    </Text>

                    {PLATAFORMAS_TRABALHO.map((cat) => (
                      <View key={cat.categoria} style={styles.platformCategoryGroup}>
                        <Text style={styles.platformCategoryTitle}>{cat.categoria}</Text>
                        <View style={styles.platformChipsWrap}>
                          {cat.itens.map((item) => {
                            const isSelected = form.workPlatforms.includes(item);
                            return (
                              <TouchableOpacity
                                key={item}
                                style={[styles.chip, isSelected && styles.chipActive]}
                                onPress={() => togglePlataforma(item)}
                                activeOpacity={0.7}
                              >
                                {isSelected && (
                                  <Ionicons name="checkmark-circle" size={15} color={colors.textOnPrimary} />
                                )}
                                <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                                  {item}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {/* Seleção de Marca e Modelo (FIPE vs Manual) */}
                <Text style={styles.label}>Marca e Modelo *</Text>
                {!modoManualVeiculo ? (
                  <View style={styles.fipeGroup}>
                    {/* Botão Selecionar Marca */}
                    <TouchableOpacity
                      style={styles.selectInput}
                      onPress={handleAbrirModalMarcas}
                    >
                      <Text style={marcaSelecionada ? styles.selectText : styles.placeholderText}>
                        {marcaSelecionada ? marcaSelecionada.nome : 'Selecione a Marca (FIPE)'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
                    </TouchableOpacity>

                    {/* Botão Selecionar Modelo */}
                    <TouchableOpacity
                      style={[styles.selectInput, !marcaSelecionada && { opacity: 0.6 }]}
                      onPress={() => {
                        if (!marcaSelecionada) {
                          Alert.alert('Atenção', 'Selecione a marca primeiro.');
                          return;
                        }
                        setShowModalModelos(true);
                      }}
                      disabled={!marcaSelecionada}
                    >
                      <Text style={modeloSelecionado ? styles.selectText : styles.placeholderText}>
                        {modeloSelecionado ? modeloSelecionado.nome : 'Selecione o Modelo'}
                      </Text>
                      <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.toggleManualBtn}
                      onPress={() => setModoManualVeiculo(true)}
                    >
                      <Ionicons name="create-outline" size={16} color={colors.primary} />
                      <Text style={styles.toggleManualText}>Não encontrou na lista? Digitar manualmente</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.fipeGroup}>
                    <TextInput
                      style={styles.input}
                      value={form.carModel}
                      onChangeText={(t) => setForm((prev) => ({ ...prev, carModel: t }))}
                      placeholder="Ex: Chevrolet Onix Plus 1.0 Turbo"
                      placeholderTextColor={colors.muted}
                    />
                    <TouchableOpacity
                      style={styles.toggleManualBtn}
                      onPress={handleAlternarParaFipe}
                    >
                      <Ionicons name="search-outline" size={16} color={colors.primary} />
                      <Text style={styles.toggleManualText}>Buscar no catálogo oficial (FIPE)</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Placa com Máscara */}
                <Text style={styles.label}>Placa</Text>
                <TextInput
                  style={styles.input}
                  value={form.carPlate}
                  onChangeText={(t) => setForm((prev) => ({ ...prev, carPlate: maskPlate(t) }))}
                  placeholder="Ex: ABC-1234 ou ABC-1D23"
                  placeholderTextColor={colors.muted}
                  maxLength={8}
                  autoCapitalize="characters"
                />

                {/* Ano */}
                <Text style={styles.label}>Ano de Fabricação</Text>
                <TextInput
                  style={styles.input}
                  value={form.carYear}
                  onChangeText={(t) => setForm((prev) => ({ ...prev, carYear: t.replace(/\D/g, '') }))}
                  keyboardType="numeric"
                  placeholder="Ex: 2023"
                  placeholderTextColor={colors.muted}
                  maxLength={4}
                />

                {/* Combustível */}
                <Text style={styles.label}>Combustível *</Text>
                <TouchableOpacity
                  style={styles.selectInput}
                  onPress={() => setShowModalCombustivel(true)}
                >
                  <Text style={form.carFuel ? styles.selectText : styles.placeholderText}>
                    {form.carFuel || 'Selecione o combustível'}
                  </Text>
                  <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
                </TouchableOpacity>

                {/* Odômetro / Km Atual com Máscara */}
                <Text style={styles.label}>Quilometragem Atual (Km)</Text>
                <TextInput
                  style={styles.input}
                  value={form.kmAtual}
                  onChangeText={handleKmChange}
                  keyboardType="numeric"
                  placeholder="Ex: 45.000"
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  onFocus={() => {
                    setTimeout(() => {
                      scrollRef.current?.scrollToEnd({ animated: true });
                    }, 250);
                  }}
                />

                {/* Consumo Estimado */}
                <Text style={styles.label}>
                  {form.carFuel?.toLowerCase().includes('eletr')
                    ? 'Consumo estimado (kWh/100km)'
                    : 'Consumo estimado (Km/L)'}
                </Text>
                <TextInput
                  style={styles.input}
                  value={form.consumoEstimado}
                  onChangeText={(t) => setForm((prev) => ({ ...prev, consumoEstimado: t }))}
                  keyboardType="decimal-pad"
                  placeholder="10"
                  placeholderTextColor={colors.muted}
                  onFocus={() => {
                    setTimeout(() => {
                      scrollRef.current?.scrollToEnd({ animated: true });
                    }, 250);
                  }}
                />

                {/* Botão Salvar */}
                <TouchableOpacity
                  style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                  onPress={handleSalvar}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>
                    {saving ? 'SALVANDO...' : editingVehicle ? 'SALVAR ALTERAÇÕES' : 'ADICIONAR VEÍCULO'}
                  </Text>
                </TouchableOpacity>
                <View style={{ height: 40 }} />
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>

        {/* Feedback visual de falha de conexão */}
        <Toast
          visible={toastVisible}
          message={toastMessage}
          type={toastType}
          onDismiss={() => setToastVisible(false)}
        />
      </Modal>

      {/* Modal FIPE de Marcas */}
      <SelectionModal
        visible={showModalMarcas}
        onClose={() => setShowModalMarcas(false)}
        title="Selecione a Marca"
        data={marcas}
        onSelect={(marca) => {
          setMarcaSelecionada(marca);
          setShowModalMarcas(false);
          setShowModalModelos(true);
        }}
        onManualOption={() => {
          setShowModalMarcas(false);
          setModoManualVeiculo(true);
        }}
      />

      {/* Modal FIPE de Modelos */}
      <SelectionModal
        visible={showModalModelos}
        onClose={() => setShowModalModelos(false)}
        title={`Modelos ${marcaSelecionada?.nome ?? ''}`}
        data={modelosDaMarca}
        onSelect={(modelo) => {
          setModeloSelecionado(modelo);
          setShowModalModelos(false);
        }}
        onManualOption={() => {
          setShowModalModelos(false);
          setModoManualVeiculo(true);
        }}
      />

      {/* Modal de Combustível */}
      <SelectionModal
        visible={showModalCombustivel}
        onClose={() => setShowModalCombustivel(false)}
        title="Selecione o Combustível"
        data={COMBUSTIVEIS}
        onSelect={(item) => {
          setForm((prev) => ({ ...prev, carFuel: item.nome }));
          setShowModalCombustivel(false);
        }}
      />

      {/* Toast para a tela principal da Garagem quando modal estiver fechado */}
      <Toast
        visible={!modalVisible && toastVisible}
        message={toastMessage}
        type={toastType}
        onDismiss={() => setToastVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  title: { color: colors.text, fontSize: 26, fontWeight: 'bold' },
  subtitle: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  addButton: {
    backgroundColor: colors.primary,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  emptyBox: { alignItems: 'center', paddingVertical: 60, gap: 8 },
  emptyText: { color: colors.muted, fontSize: 16 },
  emptyHint: { color: colors.muted, fontSize: 13 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 10,
  },
  cardActive: { borderColor: colors.primary, backgroundColor: colors.primary + '12' },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
  iconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.inputBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: { backgroundColor: colors.primary },
  cardInfo: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardName: { color: colors.text, fontSize: 15, fontWeight: 'bold', flex: 1 },
  cardNameActive: { color: colors.primary },
  activeBadge: {
    backgroundColor: colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  activeBadgeText: { color: colors.textOnPrimary, fontSize: 9, fontWeight: 'bold' },
  cardSub: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  cardFuncao: { color: colors.muted, fontSize: 12, marginTop: 3 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 8 },
  ativarBtn: {
    backgroundColor: colors.primary + '22',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  ativarBtnText: { color: colors.primary, fontSize: 12, fontWeight: 'bold' },
  editBtn: {
    backgroundColor: colors.inputBackground,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  platformsBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  platformBadge: {
    backgroundColor: colors.inputBackground,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  platformBadgeText: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  keyboardAvoidingView: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    maxHeight: '88%',
  },
  sheetScrollContent: {
    paddingBottom: 40,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.mutedLight,
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    textAlign: 'center',
  },
  label: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 6,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: colors.inputBackground,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  typeBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary + '22',
  },
  typeBtnText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  typeBtnTextActive: {
    color: colors.primary,
    fontWeight: 'bold',
  },
  fipeGroup: {
    gap: 8,
  },
  input: {
    backgroundColor: colors.inputBackground,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  selectInput: {
    backgroundColor: colors.inputBackground,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: colors.borderLight,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectText: {
    color: colors.text,
    fontSize: 14,
  },
  placeholderText: {
    color: colors.muted,
    fontSize: 14,
  },
  toggleManualBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  toggleManualText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },
  workPlatformsContainer: {
    marginTop: 14,
    marginBottom: 4,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.borderLight,
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionHeaderTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: 'bold',
  },
  sectionHeaderSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    marginBottom: 4,
  },
  platformCategoryGroup: {
    marginTop: 6,
  },
  platformCategoryTitle: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  platformChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
  },
  saveBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 20,
  },
  saveBtnText: {
    color: colors.textOnPrimary,
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
});
