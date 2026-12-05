// Les dates du serveur sont en UTC mais arrivent sans fuseau : on force le "Z"
export const parseServerDate = (iso) => {
  if (!iso) return new Date(NaN);
  let s = String(iso).replace(/(\.\d{3})\d+/, '$1');
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(s)) s += 'Z';
  return new Date(s);
};

export const formatDateTime = (iso) => {
  const d = parseServerDate(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const timeLeftLabel = (iso) => {
  const diff = parseServerDate(iso).getTime() - Date.now();
  if (isNaN(diff)) return '';
  if (diff <= 0) return 'Date limite dépassée';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `Il reste ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Il reste ${hours} h ${minutes % 60} min`;
  return `Il reste ${Math.floor(hours / 24)} j ${hours % 24} h`;
};