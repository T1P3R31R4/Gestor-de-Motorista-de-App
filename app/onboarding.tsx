import { colors } from '@/constants/AppColors';
import {
  getMaintenanceReminders,
  saveOnboardingAndStart
} from '@/database/services';
import { logger } from '@/utils/logger';
import { maskCurrency, maskMileage, maskPlate, unmaskNumeric } from '@/utils/masks';
import { parseMoney } from '@/utils/parseMoney';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { FipeItem, SelectionModal } from '../components/selectionModal';

interface OnboardingProps {
  onComplete: () => void;
}

type LembreteManutencao = { id: number; title: string; last_km: number; interval_km: number; notes: string };
type TipoVeiculo = 'carros' | 'motos' | 'caminhoes';

const COMBUSTIVEIS: FipeItem[] = [
  { codigo: 'flex', nome: 'Flex (Gasolina/Álcool)' },
  { codigo: 'gasolina', nome: 'Gasolina' },
  { codigo: 'alcool', nome: 'Álcool (Etanol)' },
  { codigo: 'diesel', nome: 'Diesel' },
  { codigo: 'gnv', nome: 'GNV (Gás Natural)' },
  { codigo: 'eletrico', nome: 'Elétrico' },
  { codigo: 'hibrido', nome: 'Híbrido' },
];

// Base de conhecimento estruturada para a Inteligência Artificial depois
const PLATAFORMAS_TRABALHO = [
  {
    categoria: 'Transporte de Passageiros',
    itens: ['Uber', '99', 'inDrive', 'Garupa', 'Lady Driver', 'BláBláCar']
  },
  {
    categoria: 'Entregas Rápidas (Comida/Mercado)',
    itens: ['iFood', 'Zé Delivery', 'Rappi', 'Aiqfome']
  },
  {
    categoria: 'E-commerce e Pacotes',
    itens: ['Mercado Envios Extra', 'Shopee (SPX)', 'Amazon (Diálogo)', 'Loggi', 'Lalamove', 'ASAP Log', 'Eu Entrego', 'Borzo']
  },
  {
    categoria: 'Cargas e Fretes Pesados',
    itens: ['Fretebras', 'Truckpad', 'Sontra Cargo']
  },
  {
    categoria: 'Independentes',
    itens: ['Particulares (Lanches/Farmácia)', 'Fretes e Mudanças', 'Outro App']
  }
];

export default function OnboardingScreen({ onComplete }: OnboardingProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [loading, setLoading] = useState(false);

  const [nome, setNome] = useState('');
  const [meta, setMeta] = useState('4000,00'); 
  
  const [tipoVeiculo, setTipoVeiculo] = useState<TipoVeiculo>('carros');
  const [funcaoVeiculo, setFuncaoVeiculo] = useState<'trabalho' | 'passeio'>('trabalho');
  const [plataformasSelecionadas, setPlataformasSelecionadas] = useState<string[]>([]);
  
  const [marcas, setMarcas] = useState<FipeItem[]>([]);
  const [modelosDaMarca, setModelosDaMarca] = useState<FipeItem[]>([]);
  const [marcaSelecionada, setMarcaSelecionada] = useState<FipeItem | null>(null);
  const [modeloSelecionado, setModeloSelecionado] = useState<FipeItem | null>(null);
  const [combustivelSelecionado, setCombustivelSelecionado] = useState<FipeItem | null>(null);
  
  const [showModalMarcas, setShowModalMarcas] = useState(false);
  const [showModalModelos, setShowModalModelos] = useState(false);
  const [showModalCombustivel, setShowModalCombustivel] = useState(false);
  
  const [modoManualVeiculo, setModoManualVeiculo] = useState(false);
  const [modeloDigitado, setModeloDigitado] = useState('');

  const [placa, setPlaca] = useState('');
  const [placaError, setPlacaError] = useState(false);

  const [ano, setAno] = useState('');
  const [kmAtual, setKmAtual] = useState('');
  const [consumo, setConsumo] = useState('10,00'); 

  const [lembretes, setLembretes] = useState<LembreteManutencao[]>([]);
  const [oleoKm, setOleoKm] = useState('');
  const [pneusKm, setPneusKm] = useState('');
  const [correiaKm, setCorreiaKm] = useState('');

  const [restoreMode, setRestoreMode] = useState(false);
  const [backupJson, setBackupJson] = useState('');
  const successScale = useRef(new Animated.Value(1)).current;

  // LINHA DO TEMPO DINÂMICA
  const stepsSequence = useMemo(() => {
    const sequence = ['welcome', 'driver', 'vehicle'];
    if (funcaoVeiculo === 'trabalho') sequence.push('platforms');
    sequence.push('maintenance', 'finish');
    return sequence;
  }, [funcaoVeiculo]);

  const TOTAL_STEPS = stepsSequence.length;
  const currentStepId = stepsSequence[stepIndex];
  const progress = ((stepIndex + 1) / TOTAL_STEPS) * 100;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await getMaintenanceReminders();
        if (!cancelled) setLembretes(rows);
      } catch (error) {
        logger.error({ context: 'Onboarding.loadMaintenanceReminders', message: 'Falha.', error });
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (currentStepId !== 'finish') return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(successScale, { toValue: 1.06, duration: 600, useNativeDriver: true }),
        Animated.timing(successScale, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [currentStepId, successScale]);

  useEffect(() => {
    setMarcaSelecionada(null);
    setModeloSelecionado(null);
    setMarcas([]);
    setModoManualVeiculo(false);
  }, [tipoVeiculo]);

  useEffect(() => {
    if (currentStepId === 'vehicle' && marcas.length === 0 && !modoManualVeiculo) {
      fetch(`https://parallelum.com.br/fipe/api/v1/${tipoVeiculo}/marcas`)
        .then((res) => res.json())
        .then((data) => setMarcas(data))
        .catch((err) => {
          logger.error({ context: 'FIPE.Marcas', message: 'Erro ao buscar marcas', error: err });
          setModoManualVeiculo(true);
        });
    }
  }, [currentStepId, marcas.length, modoManualVeiculo, tipoVeiculo]);

  useEffect(() => {
    if (marcaSelecionada) {
      setModelosDaMarca([]); 
      setModeloSelecionado(null);
      fetch(`https://parallelum.com.br/fipe/api/v1/${tipoVeiculo}/marcas/${marcaSelecionada.codigo}/modelos`)
        .then((res) => res.json())
        .then((data) => setModelosDaMarca(data.modelos || []))
        .catch((err) => logger.error({ context: 'FIPE.Modelos', message: 'Erro buscar modelos', error: err }));
    }
  }, [marcaSelecionada, tipoVeiculo]);

  const togglePlataforma = (plat: string) => {
    setPlataformasSelecionadas((prev) => 
      prev.includes(plat) ? prev.filter(p => p !== plat) : [...prev, plat]
    );
  };

  const goNext = () => {
    if (currentStepId === 'driver') {
      const metaNum = parseMoney(meta, 0);
      if (!Number.isFinite(metaNum) || metaNum <= 0) {
        Alert.alert('Erro', 'Informe uma meta mensal válida, maior que zero.');
        return;
      }
    }

    if (currentStepId === 'vehicle') {
      if (!modoManualVeiculo && (!marcaSelecionada || !modeloSelecionado)) {
        Alert.alert('Aviso', 'Selecione a marca e o modelo do seu veículo ou clique em "Digitar manualmente".');
        return;
      }
      if (modoManualVeiculo && !modeloDigitado.trim()) {
        Alert.alert('Aviso', 'Informe o modelo do veículo.');
        return;
      }

      if (placa.trim().length > 0) {
        const placaValida = /^[A-Z]{3}-\d[0-9A-Z]\d{2}$/.test(placa);
        if (!placaValida) {
          setPlacaError(true);
          Alert.alert('Placa Inválida', 'A placa informada está incompleta ou fora do formato padrão (AAA-0000 ou AAA-0A00).');
          return;
        }
      }
      setPlacaError(false);

      if (!combustivelSelecionado) {
        Alert.alert('Erro', 'Por favor, selecione o combustível do veículo.');
        return;
      }

      const kmNum = unmaskNumeric(kmAtual);
      if (kmNum <= 0) {
        Alert.alert('Erro', 'Quilometragem atual obrigatória e deve ser maior que zero.');
        return;
      }

      const consumoNum = parseMoney(consumo, 0);
      if (!Number.isFinite(consumoNum) || consumoNum <= 0) {
        Alert.alert('Erro', 'Consumo estimado deve ser um valor numérico maior que zero.');
        return;
      }
    }

    if (currentStepId === 'platforms') {
      if (plataformasSelecionadas.length === 0) {
        Alert.alert('Atenção', 'Selecione pelo menos uma plataforma ou escolha a opção "Particulares".');
        return;
      }
    }

    if (currentStepId === 'maintenance') {
      Alert.alert(
        'Tudo certo!',
        'Lembrando que você poderá cadastrar outros veículos (como a sua moto ou carro de passeio) direto pelo painel de Configurações após finalizar.',
        [
          { text: 'Entendi', onPress: () => setStepIndex((s) => Math.min(s + 1, TOTAL_STEPS - 1)) }
        ]
      );
      return; 
    }

    setStepIndex((s) => Math.min(s + 1, TOTAL_STEPS - 1));
  };

  const goPrev = () => setStepIndex((s) => Math.max(s - 1, 0));

  const preencherNaoLembro = () => {
    const kmBase = unmaskNumeric(kmAtual) || 0;
    if (kmBase <= 0) {
      Alert.alert('Atenção', 'Informe primeiro a quilometragem atual no passo anterior.');
      return;
    }

    const kmOleo = Math.max(0, kmBase + 1000 - 10000);
    const kmPneus = Math.max(0, kmBase + 1000 - 10000);
    const kmCorreia = Math.max(0, kmBase + 1000 - 50000);

    setOleoKm(maskMileage(String(kmOleo)));
    setPneusKm(maskMileage(String(kmPneus)));
    setCorreiaKm(maskMileage(String(kmCorreia)));

    Alert.alert('Pronto', 'Vamos te avisar em aproximadamente 1.000 km para cada item.');
  };

  const handleRestore = async () => { /* ... */ };
  const handleRestoreFromFile = async () => { /* ... */ };

  const handleFinalizar = async () => {
    const kmNum = unmaskNumeric(kmAtual);
    const consumoNum = parseMoney(consumo, 10);
    const metaNum = parseMoney(meta, 4000);

    setLoading(true);
    try {
      const manutencao: { id: number; lastKm: number; intervalKm: number; notes: string }[] = [];
      const oleo = lembretes.find((l) => l.title.toLowerCase().includes('oleo'));
      const pneus = lembretes.find((l) => l.title.includes('Pneu'));
      const correia = lembretes.find((l) => l.title.includes('Correia'));

      if (oleo && oleoKm) manutencao.push({ id: oleo.id, lastKm: unmaskNumeric(oleoKm), intervalKm: oleo.interval_km, notes: oleo.notes || '' });
      if (pneus && pneusKm) manutencao.push({ id: pneus.id, lastKm: unmaskNumeric(pneusKm), intervalKm: pneus.interval_km, notes: pneus.notes || '' });
      if (tipoVeiculo !== 'motos' && correia && correiaKm) {
        manutencao.push({ id: correia.id, lastKm: unmaskNumeric(correiaKm), intervalKm: correia.interval_km, notes: correia.notes || '' });
      }

      const finalCarModel = modoManualVeiculo
        ? modeloDigitado
        : `${marcaSelecionada?.nome} ${modeloSelecionado?.nome}`;

      // Transforma o array de plataformas em uma string JSON limpa para o banco
      const plataformasJSON = funcaoVeiculo === 'trabalho' ? JSON.stringify(plataformasSelecionadas) : undefined;

      await saveOnboardingAndStart({
        driverName: nome || undefined,
        metaMensal: metaNum,
        vehicleType: tipoVeiculo, 
        carModel: finalCarModel || undefined,
        carPlate: placa || undefined,
        carYear: ano || undefined,
        kmAtual: kmNum,
        consumoEstimado: consumoNum,
        carFuel: combustivelSelecionado?.nome || undefined,
        carFunction: funcaoVeiculo, 
        workPlatforms: plataformasJSON,
        manutencao: manutencao.length ? manutencao : undefined,
      });

      onComplete();
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível concluir a configuração inicial.');
      logger.error({ context: 'Onboarding.handleFinalizar', message: 'Falha ao concluir onboarding.', error });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.kicker}>Gestor Motorista PRO</Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progress}%` }]} />
        </View>
        <Text style={styles.progressText}>Passo {stepIndex + 1} de {TOTAL_STEPS}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {currentStepId === 'welcome' && (
          <View>
            <Ionicons name="car-sport" size={56} color={colors.primary} style={styles.heroIcon} />
            <Text style={styles.title}>Boas-vindas ao Nível PRO</Text>
            <Text style={styles.subtitle}>Chega de rodar no escuro. A partir de hoje, seu carro é uma empresa e você é o diretor.</Text>

            <TouchableOpacity style={styles.secondaryButton} onPress={() => setRestoreMode((v) => !v)}>
              <Text style={styles.secondaryButtonText}>{restoreMode ? 'Fechar restauração' : 'Já tem uma conta? Restaurar Backup'}</Text>
            </TouchableOpacity>

            {restoreMode && (
              <View style={styles.restoreBox}>
                <Text style={styles.label}>Cole o JSON do backup</Text>
                <TextInput
                  style={[styles.input, styles.inputMultiline]}
                  value={backupJson}
                  onChangeText={setBackupJson}
                  multiline
                  placeholder="Cole aqui o JSON completo do backup"
                  placeholderTextColor={colors.muted}
                />
                <TouchableOpacity style={styles.actionButton} onPress={handleRestore} disabled={loading}>
                  <Text style={styles.actionButtonText}>{loading ? 'RESTAURANDO...' : 'RESTAURAR AGORA'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.secondaryButton} onPress={handleRestoreFromFile} disabled={loading}>
                  <Text style={styles.secondaryButtonText}>Selecionar arquivo .json</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {currentStepId === 'driver' && (
          <View>
            <Text style={styles.title}>Motorista e Meta</Text>
            <Text style={styles.label}>Nome ou apelido</Text>
            <TextInput style={styles.input} value={nome} onChangeText={setNome} placeholder="Ex: Tiago" placeholderTextColor={colors.muted} />

            <Text style={styles.label}>Meta de faturamento mensal (R$)</Text>
            <TextInput 
              style={styles.input} 
              value={meta} 
              onChangeText={(t) => setMeta(maskCurrency(t))} 
              keyboardType="numeric" 
              placeholder="4.000,00" 
              placeholderTextColor={colors.muted} 
            />
            <Text style={styles.hint}>Sugestão inicial: R$ 4.000,00</Text>
          </View>
        )}

        {currentStepId === 'vehicle' && (
          <View>
            <Text style={styles.title}>O Veículo</Text>

            <View style={styles.typeSelectorContainer}>
              {(['carros', 'motos', 'caminhoes'] as TipoVeiculo[]).map((tipo) => (
                <TouchableOpacity
                  key={tipo}
                  style={[styles.typeButton, tipoVeiculo === tipo && styles.typeButtonActive]}
                  onPress={() => setTipoVeiculo(tipo)}
                >
                  <Text style={[styles.typeButtonText, tipoVeiculo === tipo && styles.typeButtonTextActive]}>
                    {tipo.charAt(0).toUpperCase() + tipo.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            
            {modoManualVeiculo ? (
              <>
                <Text style={styles.label}>Modelo do veículo</Text>
                <TextInput 
                  style={styles.input} 
                  value={modeloDigitado} 
                  onChangeText={setModeloDigitado} 
                  placeholder="Ex: Onix 1.0" 
                  placeholderTextColor={colors.muted} 
                />
                <TouchableOpacity onPress={() => setModoManualVeiculo(false)}>
                  <Text style={[styles.hint, { color: colors.primary, marginTop: 4 }]}>
                    Voltar para seleção por marca
                  </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.label}>Marca do veículo</Text>
                <TouchableOpacity 
                  style={styles.selectInput} 
                  onPress={() => setShowModalMarcas(true)}
                >
                  <Text style={marcaSelecionada ? styles.selectText : styles.placeholderText}>
                    {marcaSelecionada?.nome || 'Selecione a marca'}
                  </Text>
                  <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
                </TouchableOpacity>

                <Text style={styles.label}>Modelo do veículo</Text>
                <TouchableOpacity 
                  style={[styles.selectInput, !marcaSelecionada && { opacity: 0.5 }]} 
                  onPress={() => marcaSelecionada && setShowModalModelos(true)}
                  disabled={!marcaSelecionada}
                >
                  <Text style={modeloSelecionado ? styles.selectText : styles.placeholderText}>
                    {modeloSelecionado?.nome || 'Selecione o modelo'}
                  </Text>
                  <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </>
            )}

            <Text style={styles.label}>Placa (opcional)</Text>
            <TextInput 
              style={[styles.input, placaError && styles.inputError]} 
              value={placa} 
              onChangeText={(t) => {
                setPlaca(maskPlate(t));
                if (placaError) setPlacaError(false);
              }}
              maxLength={8} 
              placeholder="AAA-0A00" 
              placeholderTextColor={colors.muted} 
              autoCapitalize="characters"
            />
            {placaError && <Text style={styles.errorText}>Placa incorreta ou incompleta.</Text>}

            <Text style={styles.label}>Ano (opcional)</Text>
            <TextInput style={styles.input} value={ano} onChangeText={setAno} keyboardType="numeric" maxLength={4} placeholder="2023" placeholderTextColor={colors.muted} />
            
            <Text style={styles.label}>Combustível principal</Text>
            <TouchableOpacity 
              style={styles.selectInput} 
              onPress={() => setShowModalCombustivel(true)}
            >
              <Text style={combustivelSelecionado ? styles.selectText : styles.placeholderText}>
                {combustivelSelecionado?.nome || 'Selecione o combustível'}
              </Text>
              <Ionicons name="chevron-down" size={20} color={colors.textSecondary} />
            </TouchableOpacity>

            <Text style={styles.label}>Quilometragem atual (obrigatório)</Text>
            <TextInput 
              style={styles.input} 
              value={kmAtual} 
              onChangeText={(t) => setKmAtual(maskMileage(t))} 
              keyboardType="numeric" 
              placeholder="Ex: 45.000" 
              placeholderTextColor={colors.muted} 
            />

            <Text style={styles.label}>Consumo medio estimado (Km/L)</Text>
            <TextInput 
              style={styles.input} 
              value={consumo} 
              onChangeText={(t) => setConsumo(maskCurrency(t))} 
              keyboardType="numeric" 
              placeholder="10,00" 
              placeholderTextColor={colors.muted} 
            />

            <Text style={styles.label}>Qual a função deste veículo?</Text>
            <View style={styles.typeSelectorContainer}>
              <TouchableOpacity
                style={[styles.typeButton, funcaoVeiculo === 'trabalho' && styles.typeButtonActive]}
                onPress={() => setFuncaoVeiculo('trabalho')}
              >
                <Text style={[styles.typeButtonText, funcaoVeiculo === 'trabalho' && styles.typeButtonTextActive]}>
                  Trabalho / App
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.typeButton, funcaoVeiculo === 'passeio' && styles.typeButtonActive]}
                onPress={() => setFuncaoVeiculo('passeio')}
              >
                <Text style={[styles.typeButtonText, funcaoVeiculo === 'passeio' && styles.typeButtonTextActive]}>
                  Só Passeio
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* NOVO PASSO CONDICIONAL: PLATAFORMAS */}
        {currentStepId === 'platforms' && (
          <View>
            <Text style={styles.title}>Onde você roda?</Text>
            <Text style={styles.subtitle}>Selecione todas as plataformas e modalidades que você faz com este veículo.</Text>

            {PLATAFORMAS_TRABALHO.map((grupo) => (
              <View key={grupo.categoria} style={styles.platformGroup}>
                <Text style={styles.platformCategoryTitle}>{grupo.categoria}</Text>
                <View style={styles.chipsContainer}>
                  {grupo.itens.map((plat) => {
                    const isSelected = plataformasSelecionadas.includes(plat);
                    return (
                      <TouchableOpacity
                        key={plat}
                        style={[styles.chip, isSelected && styles.chipActive]}
                        onPress={() => togglePlataforma(plat)}
                      >
                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                          {plat}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        )}

        {currentStepId === 'maintenance' && (
          <View>
            <Text style={styles.title}>Raio-X da Manutenção</Text>
            <Text style={styles.label}>Km da última troca de óleo</Text>
            <TextInput 
              style={styles.input} 
              value={oleoKm} 
              onChangeText={(t) => setOleoKm(maskMileage(t))} 
              keyboardType="numeric" 
              placeholder="Ex: 40.000" 
              placeholderTextColor={colors.muted} 
            />

            <Text style={styles.label}>Km do último rodízio de pneus</Text>
            <TextInput 
              style={styles.input} 
              value={pneusKm} 
              onChangeText={(t) => setPneusKm(maskMileage(t))} 
              keyboardType="numeric" 
              placeholder="Ex: 38.000" 
              placeholderTextColor={colors.muted} 
            />

            {tipoVeiculo !== 'motos' && (
              <>
                <Text style={styles.label}>Km da última troca da correia dentada</Text>
                <TextInput 
                  style={styles.input} 
                  value={correiaKm} 
                  onChangeText={(t) => setCorreiaKm(maskMileage(t))} 
                  keyboardType="numeric" 
                  placeholder="Ex: 20.000" 
                  placeholderTextColor={colors.muted} 
                />
              </>
            )}

            <TouchableOpacity style={styles.secondaryButton} onPress={preencherNaoLembro}>
              <Text style={styles.secondaryButtonText}>Não lembro, avisar em 1.000 km</Text>
            </TouchableOpacity>
          </View>
        )}

        {currentStepId === 'finish' && (
          <View>
            <Animated.View style={[styles.heroIcon, { transform: [{ scale: successScale }] }]}>
              <Ionicons name="checkmark-circle" size={70} color={colors.primary} />
            </Animated.View>
            <Text style={styles.title}>Tudo Pronto!</Text>
            <Text style={styles.subtitle}>Seu ambiente foi preparado. Daqui pra frente, você só registra e o app faz as contas.</Text>
          </View>
        )}
      </ScrollView>

      <SelectionModal
        visible={showModalMarcas}
        title="Selecione a Marca"
        data={marcas}
        onClose={() => setShowModalMarcas(false)}
        onManualOption={() => {
          setShowModalMarcas(false);
          setModoManualVeiculo(true);
        }}
        onSelect={(marca) => {
          setMarcaSelecionada(marca);
          setShowModalMarcas(false);
        }}
      />

      <SelectionModal
        visible={showModalModelos}
        title="Selecione o Modelo"
        data={modelosDaMarca}
        onClose={() => setShowModalModelos(false)}
        onManualOption={() => {
          setShowModalModelos(false);
          setModoManualVeiculo(true);
        }}
        onSelect={(modelo) => {
          setModeloSelecionado(modelo);
          setShowModalModelos(false);
        }}
      />

      <SelectionModal
        visible={showModalCombustivel}
        title="Selecione o Combustível"
        data={COMBUSTIVEIS}
        onClose={() => setShowModalCombustivel(false)}
        onSelect={(combustivel) => {
          setCombustivelSelecionado(combustivel);
          setShowModalCombustivel(false);
        }}
      />

      <View style={styles.footer}>
        {stepIndex > 0 && (
          <TouchableOpacity style={styles.navGhost} onPress={goPrev} disabled={loading}>
            <Text style={styles.navGhostText}>Voltar</Text>
          </TouchableOpacity>
        )}

        {stepIndex < TOTAL_STEPS - 1 ? (
          <TouchableOpacity style={styles.navPrimary} onPress={goNext} disabled={loading}>
            <Text style={styles.navPrimaryText}>Continuar</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.navPrimary} onPress={handleFinalizar} disabled={loading}>
            <Text style={styles.navPrimaryText}>{loading ? 'FINALIZANDO...' : 'IR PARA O PAINEL'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 24, paddingTop: 52, paddingBottom: 10 },
  kicker: { color: colors.primary, fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  progressTrack: { height: 6, backgroundColor: colors.inputBackground, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: colors.primary, borderRadius: 999 },
  progressText: { color: colors.textSecondary, fontSize: 12, marginTop: 6 },
  content: { padding: 24, paddingBottom: 12 },
  heroIcon: { marginBottom: 14 },
  title: { color: colors.text, fontSize: 28, fontWeight: 'bold', marginBottom: 10 },
  subtitle: { color: colors.textSecondary, fontSize: 15, lineHeight: 22, marginBottom: 18 },
  label: { color: colors.textSecondary, fontSize: 14, marginTop: 10, marginBottom: 6 },
  input: { backgroundColor: colors.surface, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 13, fontSize: 16 },
  inputError: { borderColor: colors.danger || '#FF3B30', borderWidth: 1.5 },
  errorText: { color: colors.danger || '#FF3B30', fontSize: 12, marginTop: 4, fontWeight: '500' },
  inputMultiline: { minHeight: 120, textAlignVertical: 'top' },
  hint: { color: colors.warning, fontSize: 12, marginTop: 8 },
  restoreBox: { marginTop: 12, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surface, gap: 8 },
  actionButton: { backgroundColor: colors.primary, padding: 14, borderRadius: 10, alignItems: 'center' },
  actionButtonText: { color: colors.textOnPrimary, fontWeight: 'bold' },
  secondaryButton: { marginTop: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.warning, padding: 12, borderRadius: 10, alignItems: 'center' },
  secondaryButtonText: { color: colors.warning, fontWeight: 'bold' },
  footer: { padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  navGhost: { paddingVertical: 14, paddingHorizontal: 18 },
  navGhostText: { color: colors.textSecondary, fontWeight: 'bold' },
  navPrimary: { flex: 1, backgroundColor: colors.primary, paddingVertical: 15, borderRadius: 12, alignItems: 'center' },
  navPrimaryText: { color: colors.textOnPrimary, fontWeight: 'bold', fontSize: 16 },
  selectInput: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectText: { color: colors.text, fontSize: 16, flex: 1 },
  placeholderText: { color: colors.muted, fontSize: 16, flex: 1 },
  typeSelectorContainer: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, gap: 8 },
  typeButton: { flex: 1, paddingVertical: 12, borderWidth: 1, borderColor: colors.border, borderRadius: 10, alignItems: 'center', backgroundColor: colors.surface },
  typeButtonActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeButtonText: { color: colors.textSecondary, fontWeight: 'bold' },
  typeButtonTextActive: { color: colors.textOnPrimary },
  
  // NOVOS ESTILOS PARA OS CHIPS DE PLATAFORMA
  platformGroup: {
    marginBottom: 20,
  },
  platformCategoryTitle: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.text,
    fontSize: 14,
  },
  chipTextActive: {
    color: colors.textOnPrimary,
    fontWeight: 'bold',
  },
});