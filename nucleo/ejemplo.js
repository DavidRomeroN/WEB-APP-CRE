// Datos INVENTADOS para probar. Ningún nombre, código, celular ni dirección es real.
export const CENTRO = { lat: -15.4935, lon: -70.1357 };
const f = (codigo, nombre, direccion, referencia, dias, saldo, cuotas, dLat, dLon, analista = 'CARLOS APAZA') => ({
  codigo, nombre, celular: '000000' + codigo.slice(-3), direccion, referencia,
  estado: dias > 0 ? 'Vencido' : 'Vigente', dias_mora: dias, saldo_vencido: saldo, cuotas_vencidas: cuotas, ultimo_pago: null,
  ...(dLat == null ? {} : { lat: CENTRO.lat + dLat, lon: CENTRO.lon + dLon }), analista,
});

export const SOCIOS_EJEMPLO = [
  f('004512', 'María Quispe Mamani', 'Jr. Lima 245', 'Frente a la botica, portón verde', 6, 64000, 2, 0.0031, -0.0012),
  f('002781', 'Rosa Turpo Huanca', 'Mercado Túpac Amaru, puesto 18', 'Venta de abarrotes', 34, 215000, 4, -0.0042, 0.0025),
  f('006033', 'Juan Condori Apaza', 'Av. Circunvalación 1120', 'Taller de motos', 2, 32000, 1, 0.0058, 0.0061),
  f('003390', 'Luis Mamani Ccori', 'Jr. Puno 410', 'Segundo piso', 9, 48050, 1, -0.0015, -0.0053),
  f('005127', 'Elena Ccama Pari', 'Urb. Las Mercedes, Mz. C Lt. 7', 'Cerca al parque', 4, 27500, 1, 0.0072, -0.0068),
  f('001946', 'Ana Pari Choque', 'Urb. La Capilla, Mz. B Lt. 4', 'Casa de dos pisos, ladrillo', 18, 130000, 3, null),
  f('007201', 'Néstor Huanca Cutipa', 'Jr. Moquegua 512', 'Costado de la panadería', 1, 18000, 1, -0.0061, -0.0021),
  f('004877', 'Yolanda Apaza Larico', 'Av. Huancané 890', 'Bodega esquina', 12, 91000, 2, -0.0024, 0.0078),
  f('008115', 'Percy Calsin Mamani', 'Jr. Cusco 133', 'Portón negro', 0, 25000, 1, 0.0012, 0.0034),
  f('009004', 'Silvia Choque Ticona', 'Jr. Ayacucho 77', 'Tienda de lanas', 7, 56000, 2, 0.002, 0.004, 'ROXANA LIPA'),
  f('009118', 'Edgar Lipa Coila', 'Av. Tacna 640', 'Grifo al frente', 41, 310000, 5, -0.005, 0.001, 'ROXANA LIPA'),
];
