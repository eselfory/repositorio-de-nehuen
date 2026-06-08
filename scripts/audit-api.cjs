const baseUrl = 'http://localhost:4000/api'

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {})
    }
  })
  const text = await response.text()
  let body = text
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  return { status: response.status, body }
}

async function main() {
  const login = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@kiosko.com', password: 'admin123' })
  })
  if (!login.body?.token) throw new Error('No se pudo iniciar sesion para auditar')

  const headers = { Authorization: `Bearer ${login.body.token}` }
  const productos = await request('/productos', { headers })
  const producto = productos.body?.[0]
  if (!producto) throw new Error('No hay producto seed para auditar')

  const cases = [
    {
      name: 'venta cantidad negativa',
      path: '/ventas',
      body: {
        metodoPago: 'EFECTIVO',
        items: [{ productoId: producto.id, cantidad: -3, precioUnit: 1200 }]
      },
      expectReject: true
    },
    {
      name: 'venta precio manipulado',
      path: '/ventas',
      body: {
        metodoPago: 'EFECTIVO',
        items: [{ productoId: producto.id, cantidad: 1, precioUnit: 0.01 }]
      },
      expectReject: true
    },
    {
      name: 'venta descuento mayor al total',
      path: '/ventas',
      body: {
        metodoPago: 'EFECTIVO',
        descuento: 999999,
        items: [{ productoId: producto.id, cantidad: 1, precioUnit: 1200 }]
      },
      expectReject: true
    },
    {
      name: 'asistente confirma cantidad negativa',
      path: '/asistente/confirmar',
      body: {
        action: 'venta_crear',
        datos: { productoId: producto.id, cantidad: -10, metodoPago: 'EFECTIVO' }
      },
      expectReject: true
    },
    {
      name: 'asistente precio cero',
      path: '/asistente/confirmar',
      body: {
        action: 'precio_actualizar',
        datos: { productoId: producto.id, precioVenta: 0 }
      },
      expectReject: true
    },
    {
      name: 'producto invalido',
      path: '/productos',
      body: {
        nombre: '',
        categoriaId: 'no-existe',
        precioCompra: -1,
        precioVenta: -5,
        stockActual: -10
      },
      expectReject: true
    }
  ]

  const results = []
  for (const testCase of cases) {
    const result = await request(testCase.path, {
      method: 'POST',
      headers,
      body: JSON.stringify(testCase.body)
    })
    const rejected = result.status >= 400
    results.push({
      name: testCase.name,
      status: result.status,
      rejected,
      expected: testCase.expectReject ? 'reject' : 'accept',
      passed: testCase.expectReject ? rejected : !rejected,
      message: result.body?.message ?? result.body?.mensaje ?? null
    })
  }

  const assistantScanner = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'como conecto mi scaner para empezar a cobrar?' })
  })
  results.push({
    name: 'asistente scanner no dispara venta',
    status: assistantScanner.status,
    rejected: false,
    expected: 'support',
    passed: assistantScanner.status === 200 && assistantScanner.body?.action === 'configuracion_actualizar',
    message: assistantScanner.body?.mensaje ?? null
  })

  const assistantHelp = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'que puedes hacer?' })
  })
  results.push({
    name: 'asistente explica capacidades',
    status: assistantHelp.status,
    rejected: false,
    expected: 'help',
    passed: assistantHelp.status === 200 && assistantHelp.body?.mensaje?.includes('ventas') && assistantHelp.body?.mensaje?.includes('configuracion'),
    message: assistantHelp.body?.mensaje ?? null
  })

  const assistantCaja = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'abrir caja con 10000' })
  })
  results.push({
    name: 'asistente prepara apertura de caja',
    status: assistantCaja.status,
    rejected: false,
    expected: 'caja_abrir',
    passed: assistantCaja.status === 200 && assistantCaja.body?.action === 'caja_abrir' && assistantCaja.body?.confirmar === true,
    message: assistantCaja.body?.mensaje ?? null
  })

  const assistantProduct = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'cocacola 500 ml' })
  })
  results.push({
    name: 'asistente reconoce cocacola 500 ml',
    status: assistantProduct.status,
    rejected: false,
    expected: 'stock_consulta',
    passed: assistantProduct.status === 200 && assistantProduct.body?.action === 'stock_consulta',
    message: assistantProduct.body?.mensaje ?? null
  })

  const assistantOnlyNumber = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: '123' })
  })
  results.push({
    name: 'asistente pide producto si recibe solo numero',
    status: assistantOnlyNumber.status,
    rejected: false,
    expected: 'clarify',
    passed: assistantOnlyNumber.status === 200 && assistantOnlyNumber.body?.action === null && assistantOnlyNumber.body?.mensaje?.toLowerCase().includes('producto'),
    message: assistantOnlyNumber.body?.mensaje ?? null
  })

  const assistantStockIngreso = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'llegaron 48 gaseosa cola' })
  })
  results.push({
    name: 'asistente prepara ingreso de stock con confirmacion',
    status: assistantStockIngreso.status,
    rejected: false,
    expected: 'stock_ingreso',
    passed: assistantStockIngreso.status === 200
      && assistantStockIngreso.body?.action === 'stock_ingreso'
      && assistantStockIngreso.body?.confirmar === true
      && assistantStockIngreso.body?.datos?.cantidad === 48
      && assistantStockIngreso.body?.resumen_confirmacion?.includes('Agregar 48'),
    message: assistantStockIngreso.body?.mensaje ?? null
  })

  const assistantProductSearch = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'busca cocacola 500 ml' })
  })
  results.push({
    name: 'asistente busca producto',
    status: assistantProductSearch.status,
    rejected: false,
    expected: 'producto_buscar',
    passed: assistantProductSearch.status === 200 && assistantProductSearch.body?.action === 'producto_buscar',
    message: assistantProductSearch.body?.mensaje ?? null
  })

  const assistantPackageSize = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'tengo cocacola 500 ml' })
  })
  results.push({
    name: 'asistente no toma 500 ml como cantidad de stock',
    status: assistantPackageSize.status,
    rejected: false,
    expected: 'stock_consulta',
    passed: assistantPackageSize.status === 200 && assistantPackageSize.body?.action === 'stock_consulta' && assistantPackageSize.body?.confirmar === false,
    message: assistantPackageSize.body?.mensaje ?? null
  })

  const assistantButtonBug = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'el boton cobrar no funciona' })
  })
  results.push({
    name: 'asistente reporta bug de boton',
    status: assistantButtonBug.status,
    rejected: false,
    expected: 'error_reportado',
    passed: assistantButtonBug.status === 200
      && assistantButtonBug.body?.action === 'error_reportado'
      && assistantButtonBug.body?.datos?.modulo === 'ventas',
    message: assistantButtonBug.body?.mensaje ?? null
  })

  const assistantAiBug = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'la IA me respondio cualquier cosa' })
  })
  results.push({
    name: 'asistente reporta error propio',
    status: assistantAiBug.status,
    rejected: false,
    expected: 'ia_error_reportado',
    passed: assistantAiBug.status === 200 && assistantAiBug.body?.action === 'ia_error_reportado',
    message: assistantAiBug.body?.mensaje ?? null
  })

  const assistantFutureFeature = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'quiero exportar reportes en PDF' })
  })
  results.push({
    name: 'asistente avisa funcion futura no disponible',
    status: assistantFutureFeature.status,
    rejected: false,
    expected: 'modulo_no_disponible',
    passed: assistantFutureFeature.status === 200
      && assistantFutureFeature.body?.action === 'modulo_no_disponible'
      && assistantFutureFeature.body?.datos?.modulo === 'reportes',
    message: assistantFutureFeature.body?.mensaje ?? null
  })

  const assistantStockTypo = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'agrega al stok 30 gaseosa cola' })
  })
  results.push({
    name: 'asistente entiende stok con typo',
    status: assistantStockTypo.status,
    rejected: false,
    expected: 'stock_ingreso',
    passed: assistantStockTypo.status === 200
      && assistantStockTypo.body?.action === 'stock_ingreso'
      && assistantStockTypo.body?.confirmar === true
      && assistantStockTypo.body?.datos?.cantidad === 30,
    message: assistantStockTypo.body?.mensaje ?? null
  })

  const assistantUnknownStockProduct = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'me acaba de llegar el pedido de papas fritas kento, 40 unidades, agrega al stok' })
  })
  results.push({
    name: 'asistente guia si producto de stock no existe',
    status: assistantUnknownStockProduct.status,
    rejected: false,
    expected: 'producto_crear',
    passed: assistantUnknownStockProduct.status === 200
      && assistantUnknownStockProduct.body?.action === 'producto_crear'
      && assistantUnknownStockProduct.body?.datos?.nombre === 'Papas Fritas Kento',
    message: assistantUnknownStockProduct.body?.mensaje ?? null
  })

  const assistantStockMissingAmount = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'agrega al stok papas fritas kento' })
  })
  results.push({
    name: 'asistente pide cantidad si falta',
    status: assistantStockMissingAmount.status,
    rejected: false,
    expected: 'stock_ingreso',
    passed: assistantStockMissingAmount.status === 200
      && assistantStockMissingAmount.body?.action === 'stock_ingreso'
      && assistantStockMissingAmount.body?.mensaje?.toLowerCase().includes('cuantas'),
    message: assistantStockMissingAmount.body?.mensaje ?? null
  })

  const assistantStockHowTo = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'como agrego productos al stok' })
  })
  results.push({
    name: 'asistente explica como agregar stock',
    status: assistantStockHowTo.status,
    rejected: false,
    expected: 'navegacion',
    passed: assistantStockHowTo.status === 200
      && assistantStockHowTo.body?.action === 'navegacion'
      && assistantStockHowTo.body?.datos?.siguiente === '/stock',
    message: assistantStockHowTo.body?.mensaje ?? null
  })

  const assistantProductHowTo = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'no se como agregar productos' })
  })
  results.push({
    name: 'asistente explica como crear productos',
    status: assistantProductHowTo.status,
    rejected: false,
    expected: 'navegacion',
    passed: assistantProductHowTo.status === 200
      && assistantProductHowTo.body?.action === 'navegacion'
      && assistantProductHowTo.body?.datos?.siguiente === '/productos',
    message: assistantProductHowTo.body?.mensaje ?? null
  })

  const assistantProviderQuery = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'como se llama el proveedor que tengo' })
  })
  results.push({
    name: 'asistente consulta proveedores',
    status: assistantProviderQuery.status,
    rejected: false,
    expected: 'proveedor_consulta',
    passed: assistantProviderQuery.status === 200 && assistantProviderQuery.body?.action === 'proveedor_consulta',
    message: assistantProviderQuery.body?.mensaje ?? null
  })

  const assistantPriceAsk = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: `quiero cambiar el precio de ${producto.nombre}` })
  })
  const assistantPriceClarified = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: `${producto.nombre} 5.000` })
  })
  results.push({
    name: 'asistente recuerda cambio de precio pendiente',
    status: assistantPriceClarified.status,
    rejected: false,
    expected: 'precio_actualizar',
    passed: assistantPriceAsk.status === 200
      && assistantPriceAsk.body?.action === 'precio_actualizar'
      && assistantPriceClarified.status === 200
      && assistantPriceClarified.body?.action === 'precio_actualizar'
      && assistantPriceClarified.body?.confirmar === true
      && assistantPriceClarified.body?.datos?.precioVenta === 5000,
    message: assistantPriceClarified.body?.mensaje ?? null
  })

  const assistantAiComplaint = await request('/asistente', {
    method: 'POST',
    headers,
    body: JSON.stringify({ mensaje: 'la IA es pesima y no razona' })
  })
  results.push({
    name: 'asistente reconoce queja fuerte de ia',
    status: assistantAiComplaint.status,
    rejected: false,
    expected: 'ia_error_reportado',
    passed: assistantAiComplaint.status === 200 && assistantAiComplaint.body?.action === 'ia_error_reportado',
    message: assistantAiComplaint.body?.mensaje ?? null
  })

  const updateProduct = await request(`/productos/${producto.id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      nombre: producto.nombre,
      codigoBarras: producto.codigoBarras,
      categoriaId: producto.categoriaId ?? producto.categoria?.id,
      precioCompra: producto.precioCompra,
      precioVenta: Number(producto.precioVenta) + 1,
      stockActual: producto.stockActual,
      stockMinimo: producto.stockMinimo
    })
  })
  results.push({
    name: 'producto se puede editar',
    status: updateProduct.status,
    rejected: false,
    expected: 'accept',
    passed: updateProduct.status === 200 && Number(updateProduct.body?.precioVenta) === Number(producto.precioVenta) + 1,
    message: updateProduct.body?.message ?? null
  })

  console.log(JSON.stringify(results, null, 2))

  const failed = results.filter((result) => !result.passed)
  if (failed.length) {
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
