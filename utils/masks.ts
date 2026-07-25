// utils/masks.ts

export const maskPlate = (value: string) => {
  let v = value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  v = v.substring(0, 7);
  if (v.length > 3) {
    v = v.replace(/^([A-Z]{3})([0-9A-Z]{1,4})/, '$1-$2');
  }
  return v;
};

export const maskCurrency = (value: string) => {
  let v = value.replace(/\D/g, '');
  if (!v) return '';
  v = (parseInt(v, 10) / 100).toFixed(2);
  v = v.replace('.', ',');
  v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
  return v;
};

export const maskMileage = (value: string) => {
  let v = value.replace(/\D/g, '');
  if (!v) return '';
  v = parseInt(v, 10).toString();
  v = v.replace(/(\d)(?=(\d{3})+(?!\d))/g, '$1.');
  return v;
};

// Função auxiliar para limpar a máscara antes de salvar no banco
export const unmaskNumeric = (value: string) => {
  return parseInt(value.replace(/\D/g, ''), 10) || 0;
};