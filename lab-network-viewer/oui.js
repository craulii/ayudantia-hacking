// Prefijos OUI (primeros 3 bytes de la MAC) → fabricante.
// ponytail: ~110 entradas cubren la mayoría de equipos de lab/oficina; sin API externa, offline.
module.exports = {
  // Virtualización
  '000C29': 'VMware', '000569': 'VMware', '001C14': 'VMware', '005056': 'VMware',
  '080027': 'VirtualBox', '0A0027': 'VirtualBox', '525400': 'QEMU/KVM', '00163E': 'Xen',
  '00155D': 'Microsoft Hyper-V',
  // Raspberry Pi
  'B827EB': 'Raspberry Pi', 'DC4F22': 'Raspberry Pi', 'E45F01': 'Raspberry Pi',
  'D83ADD': 'Raspberry Pi', '2CCF67': 'Raspberry Pi', '28CDC1': 'Raspberry Pi',
  // Apple
  '3C22FB': 'Apple', '8C8590': 'Apple', 'A8BE27': 'Apple', 'ACDE48': 'Apple',
  'F0D1A9': 'Apple', '04D3CF': 'Apple', '7CD1C3': 'Apple', 'A4C361': 'Apple',
  '14109F': 'Apple', '88665A': 'Apple', 'DCA904': 'Apple',
  // Cisco / Meraki
  '001D98': 'Cisco', '00259C': 'Cisco', '6400F1': 'Cisco', '001D25': 'Cisco',
  '00000C': 'Cisco', '000E08': 'Cisco Meraki', 'E0CB4E': 'Cisco', '00DEFB': 'Cisco',
  // Microsoft
  '0050F2': 'Microsoft', '28D244': 'Microsoft', '7845C4': 'Microsoft', '000D3A': 'Microsoft',
  '6045BD': 'Microsoft', 'BC83A7': 'Microsoft',
  // Intel
  '40A93F': 'Intel', '8C8D28': 'Intel', 'A0A8CD': 'Intel', '001B21': 'Intel',
  '3CA9F4': 'Intel', '7CB27D': 'Intel', 'E4A471': 'Intel', '94659C': 'Intel',
  // Dell
  '606BBD': 'Dell', 'B083FE': 'Dell', 'F8BC12': 'Dell', 'E4434B': 'Dell',
  '00188B': 'Dell', '14FEB5': 'Dell', 'D481D7': 'Dell', 'ACFD91': 'Dell EMC',
  // HP / HPE
  '00237D': 'HP', '3C4A92': 'HP', '9CB6D0': 'HP', 'E83935': 'HP',
  '94F128': 'HP', '308D99': 'HP', 'B499BA': 'HPE', '38EAA7': 'HP',
  // Lenovo
  '001E67': 'Lenovo', '00173F': 'Lenovo', '54EE75': 'Lenovo', 'E8B1FC': 'Lenovo',
  // Asus
  '001124': 'Asus', 'A85E45': 'Asus', '2C4D54': 'Asus', '1C872C': 'Asus', '04D9F5': 'Asus',
  // Redes domésticas / SOHO
  '74D435': 'TP-Link', '548450': 'TP-Link', 'EC086B': 'TP-Link', '50C7BF': 'TP-Link',
  'C025E9': 'D-Link', '1C7EE5': 'D-Link', '28107B': 'D-Link',
  '285FDB': 'Netgear', 'C49DED': 'Netgear', '9CD36D': 'Netgear', '3894ED': 'Netgear',
  '00127F': 'Linksys', 'C04A00': 'Linksys', '48F8B3': 'Linksys',
  '0016E3': 'Ubiquiti', '788CB5': 'Ubiquiti', 'FCECDA': 'Ubiquiti', '802AA8': 'Ubiquiti',
  '24A43C': 'Ubiquiti', '687251': 'Ubiquiti',
  'F09FC2': 'MikroTik', '4C5E0C': 'MikroTik', 'CC2DE0': 'MikroTik',
  // Móviles / Asia
  'C83A35': 'Huawei', '001E10': 'Huawei', '48DB50': 'Huawei', '00664B': 'Huawei',
  '001AA0': 'ZTE', '4C09B4': 'ZTE',
  '3CBDD8': 'Samsung', '5001BB': 'Samsung', 'E8508B': 'Samsung', '8425DB': 'Samsung',
  '94350A': 'Xiaomi', '64B473': 'Xiaomi', '286C07': 'Xiaomi',
  // Otros / IoT
  '00E0B6': '3Com', 'F4F5E8': 'Google', '001AA9': 'Google', '6466B3': 'Google Nest',
  'B07FB9': 'Netgear', '001D0F': 'TP-Link', '0024B2': 'Netgear', 'DC9FDB': 'Ubiquiti',
  '00408C': 'Axis (cámara)', 'ACCC8E': 'Axis (cámara)', '000F7C': 'ACTi (cámara)',
  '0080F0': 'Panasonic', '001B11': 'D-Link', '009027': 'Intel',
  'FCFBFB': 'Cisco', 'B8AC6F': 'Dell', 'F8B156': 'Dell',
};
