export interface CategoriaPlataforma {
  categoria: string;
  itens: string[];
}

export const PLATAFORMAS_TRABALHO: CategoriaPlataforma[] = [
  {
    categoria: 'Transporte de Passageiros',
    itens: ['Uber', '99', 'inDrive', 'Garupa', 'Lady Driver', 'BláBláCar'],
  },
  {
    categoria: 'Entregas Rápidas (Comida/Mercado)',
    itens: ['iFood', 'Zé Delivery', 'Rappi', 'Aiqfome'],
  },
  {
    categoria: 'E-commerce e Pacotes',
    itens: [
      'Mercado Envios Extra',
      'Shopee (SPX)',
      'Amazon (Diálogo)',
      'Loggi',
      'Lalamove',
      'ASAP Log',
      'Eu Entrego',
      'Borzo',
    ],
  },
  {
    categoria: 'Cargas e Fretes Pesados',
    itens: ['Fretebras', 'Truckpad', 'Sontra Cargo'],
  },
  {
    categoria: 'Independentes',
    itens: ['Particulares (Lanches/Farmácia)', 'Fretes e Mudanças', 'Outro App'],
  },
];
