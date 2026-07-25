import { colors } from '@/constants/AppColors';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
} from 'react-native';

// Importando o seu BaseModal
import BaseModal from './BaseModal';

export interface FipeItem {
  codigo: string;
  nome: string;
}

interface SelectionModalProps {
  visible: boolean;
  onClose: () => void;
  data: FipeItem[];
  title: string;
  onSelect: (item: FipeItem) => void;
  onManualOption?: () => void;
}

export function SelectionModal({
  visible,
  onClose,
  data,
  title,
  onSelect,
  onManualOption,
}: SelectionModalProps) {
  const [busca, setBusca] = useState('');

  // Filtra os itens conforme o usuário digita
  const filtrados = data.filter((item) =>
    item.nome.toLowerCase().includes(busca.toLowerCase())
  );

  const handleSelect = (item: FipeItem) => {
    setBusca('');
    onSelect(item);
  };

  const handleManual = () => {
    setBusca('');
    if (onManualOption) onManualOption();
  };

  return (
    <BaseModal visible={visible} onClose={onClose} title={title}>
      
      {/* Campo de Busca */}
      <TextInput
        style={styles.input}
        placeholder="Buscar..."
        placeholderTextColor={colors.muted}
        value={busca}
        onChangeText={setBusca}
      />

      {/* Renderização da Lista com FlatList e nestedScrollEnabled */}
      {data.length === 0 ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginVertical: 20 }} />
      ) : filtrados.length === 0 ? (
        <Text style={styles.hint}>Nenhum resultado encontrado.</Text>
      ) : (
        <FlatList
          data={filtrados}
          keyExtractor={(item) => item.codigo}
          style={styles.listContainer}
          nestedScrollEnabled={true} // <-- ISSO RESOLVE O CONFLITO DE SCROLL NO ANDROID
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.modalItem}
              onPress={() => handleSelect(item)}
            >
              <Text style={styles.modalItemText}>{item.nome}</Text>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Botão de Digitar Manualmente */}
      {onManualOption && (
        <TouchableOpacity style={styles.secondaryButton} onPress={handleManual}>
          <Text style={styles.secondaryButtonText}>Não encontrou? Digitar manualmente</Text>
        </TouchableOpacity>
      )}

    </BaseModal>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 13,
    fontSize: 16,
    marginBottom: 16,
  },
  listContainer: {
    maxHeight: 300, // Limita o tamanho da lista para não empurrar os botões para fora
  },
  modalItem: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight || '#333', 
  },
  modalItemText: {
    fontSize: 16,
    color: colors.text,
  },
  secondaryButton: {
    marginTop: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.warning,
    padding: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.warning,
    fontWeight: 'bold',
  },
  hint: {
    color: colors.warning,
    fontSize: 14,
    marginTop: 16,
    textAlign: 'center',
  },
});