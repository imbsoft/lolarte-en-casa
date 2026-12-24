(()=>{
"use strict";
// Piezas de partida y reglas del negocio. Las usan la página, el servidor y las pruebas.
const slug=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const piezas = [
 ['Casita rústica','Casitas',2050,6,'24 × 18 × 18 cm','Casita de madera con techo rojo y flores pintadas. Incluye jaladera para colgar.',['0','v0','v1','v2','v3']],
 ['Casita de campo','Casitas',2550,8,'24 cm de alto','Casita de madera con fachada blanca y detalles florales.',['1']],
 ['Casita antigua','Casitas',2550,4,'26 cm de alto','Casita de madera con ventana circular y enredaderas.',['2']],
 ['Casita con regadera','Casitas',2000,5,'20 cm de alto','Casita colgante de madera con una pequeña regadera.',['3']],
 ['Ángel navideño','Navidad',3000,3,'25 cm de alto','Adorno navideño en rojo y blanco.',['c0'],true],
 ['Mesa mandala','Mesas giratorias',4200,4,'Ø 38 cm','Centro giratorio con motivos de mandala.',['c1'],true],
 ['Joyero floral','Joyeros',1800,2,'16 × 10 cm','Caja decorada para tus joyas.',['c2'],true],
 ['Charol de girasoles','Charoles',2200,4,'32 × 22 cm','Bandeja de madera con girasoles.',['c4'],true],
 ['Huevera de madera','Hueveras',2800,3,'26 cm de alto','Huevera de estilo campestre.',['c5'],true]
].map(([nombre,categoria,precio,fisico,medida,descripcion,fotos,redonda=false],id)=>({id,ruta:slug(nombre),nombre,categoria,precio,fisico,medida,descripcion,fotos,redonda,visible:true}))
const inicial=()=>({stock:piezas.map(p=>p.fisico),favoritos:[],carrito:[],pedidos:[]})

// Ecuador continental no cambia de hora. El día es el de Cuenca aunque el servidor o el teléfono estén en otra zona.
const hoy=(dias=0,ahora=Date.now())=>new Date(ahora-5*3600e3+dias*864e5).toISOString().slice(0,10)
const HORAS_RESERVA=48
const taller={responsable:'',whatsapp:'',direccion:'',horario:'',envio:200,zona:'Cuenca',dias:15}

const activo=p=>!['Cancelado','Entregado'].includes(p.estado)
const cantidad=(lineas,id)=>lineas.reduce((n,l)=>n+(l.id===id?l.unidades:0),0)
// Con servidor, las reservas llegan calculadas: el cliente no conoce los pedidos ajenos.
const reserva=(s,id)=>s.reservas?s.reservas[id]:s.pedidos.filter(activo).reduce((n,p)=>n+cantidad(p.lineas,id),0)
const libre=(s,id)=>s.stock[id]-reserva(s,id)
const lista=s=>s.piezas||piezas
const subtotal=(ls,todas=piezas)=>ls.reduce((n,l)=>n+l.unidades*(l.precio??todas[l.id].precio),0)
const envio=(modo,t=taller)=>modo==='Entrega'?t.envio:0
function exigir(ok,msg){if(!ok)throw Error(msg)}
const escrito=(d,k,min,max,msg)=>{
 const v=typeof d?.[k]==='string'?d[k].replace(/\s+/g,' ').trim():''
 exigir(v.length>=min&&v.length<=max,msg)
 return v
}

function ajustar(s,id,n){
 exigir(Number.isSafeInteger(n)&&n>=reserva(s,id)&&n<=9999,'No puedes bajar de las unidades reservadas.')
 s.stock[id]=n
}
function agregar(s,id,texto=''){
 exigir(lista(s)[id]?.visible,'Esta pieza ya no está a la venta.')
 exigir(cantidad(s.carrito,id)<libre(s,id),`No quedan más unidades de ${lista(s)[id].nombre}.`)
 texto=texto.replace(/\s+/g,' ').trim()
 exigir(texto.length<=24,'Máximo 24 caracteres.')
 const l=s.carrito.find(x=>x.id===id&&x.texto===texto)
 if(l)l.unidades++
 else s.carrito.push({id,texto,unidades:1})
}
const telefono=v=>{
 // «+593 099…» lleva un cero de más y «00593…» es otra forma de escribir el +.
 const n=String(v??'').replace(/\D/g,'').replace(/^00(?=[1-9])/,'').replace(/^5930(?=\d{8,9}$)/,'593')
 return /^0\d{8,9}$/.test(n)?'593'+n.slice(1):n
}
// «dias» es la antelación mínima. El taller puede registrar una venta para hoy mismo.
function pedir(s,datos,ahora=Date.now(),dias){
 const t=s.taller||taller,todas=lista(s),{modo,fecha}=datos
 dias=dias??t.dias
 const nombre=escrito(datos,'nombre',1,70,'Escribe tu nombre.')
 const tel=escrito(datos,'tel',7,24,'Escribe un número de celular válido.')
 const n=tel.replace(/\D/g,'')
 exigir(/^[+ 0-9()-]+$/.test(tel)&&n.length>=7&&n.length<=15,'Escribe un número de celular válido.')
 exigir(modo==='Retiro'||modo==='Entrega','Elige cómo recibir tu pedido.')
 const direccion=modo==='Entrega'?escrito(datos,'direccion',5,140,'Escribe la dirección completa para la entrega.'):''
 const nota=datos.nota?escrito(datos,'nota',0,150,'Las observaciones admiten 150 caracteres.'):''
 exigir(/^\d{4}-\d\d-\d\d$/.test(fecha)&&!Number.isNaN(Date.parse(fecha))&&new Date(fecha).toISOString().slice(0,10)===fecha,'Elige la fecha de entrega.')
 exigir(fecha>=hoy(dias,ahora),dias?`Elige una fecha con al menos ${dias} días de anticipación.`:'Elige una fecha desde hoy.')
 exigir(fecha<=hoy(365,ahora),'Elige una fecha dentro del próximo año.')
 exigir(s.carrito.length,'Tu carrito está vacío.')
 for(const p of todas)exigir(!cantidad(s.carrito,p.id)||p.visible&&cantidad(s.carrito,p.id)<=libre(s,p.id),`Ya no hay tantas unidades de ${p.nombre}. Revisa tu carrito.`)
 // El pedido guarda nombre y precio del momento: cambiarlos después no altera lo ya vendido.
 const lineas=s.carrito.map(l=>({...l,nombre:todas[l.id].nombre,precio:todas[l.id].precio}))
 const porte=envio(modo,t)
 const p={numero:s.siguiente??1001+s.pedidos.length,creado:new Date(ahora).toISOString(),vence:new Date(ahora+HORAS_RESERVA*3600e3).toISOString(),
  datos:{nombre,tel,nota,modo,direccion,fecha},lineas,porte,total:subtotal(lineas)+porte,estado:'Pendiente',intentos:[]}
 s.pedidos.unshift(p)
 s.carrito=[]
 return p.numero
}
// Una reserva sin pago no puede dejar sin piezas a los demás.
const prorrogar=(p,ahora=Date.now())=>{if(p.vence)p.vence=new Date(Math.max(Date.parse(p.vence),ahora+HORAS_RESERVA*3600e3)).toISOString()}
const vencido=(p,ahora=Date.now())=>p.estado==='Pendiente'&&!p.transferencia&&!!p.vence&&ahora>Date.parse(p.vence)
function caducar(s,ahora=Date.now()){
 const v=s.pedidos.filter(p=>vencido(p,ahora))
 for(const p of v){p.estado='Cancelado';p.motivo='Reserva vencida'}
 return v
}

// Solo para la demostración. Ningún resultado acredita un cobro.
function probar(p,aceptar){
 exigir(p.estado==='Pendiente'&&!p.transferencia,'Este pedido ya no espera un pago.')
 p.intentos.push({numero:p.numero,total:p.total,fecha:new Date().toISOString(),resultado:aceptar?'Simulación favorable':'Simulación rechazada'})
 if(aceptar)p.estado='Recibido'
}
// Transferencias: el cliente avisa, pero solo quien ve la cuenta del banco puede dar el pago por recibido.
const COMPROBANTE=/^[A-Za-z0-9-]{4,30}$/
// Un cero o un guion de más no convierten un comprobante usado en otro nuevo.
const norma=c=>String(c??'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^0+(?=.)/,'')
// Quien transfirió después de que se cancelara el pedido también tiene que poder avisar.
const avisable=p=>p.estado==='Pendiente'||p.estado==='Cancelado'&&!p.pagado&&!p.devuelto&&!p.olvidado
function avisar(p,comprobante){
 comprobante=String(comprobante??'').replace(/\s+/g,'').toUpperCase()
 exigir(avisable(p),'Este pedido ya no espera un pago.')
 exigir(COMPROBANTE.test(comprobante)&&/\d/.test(comprobante),'Escribe el número del comprobante tal como aparece en tu banco.')
 p.transferencia={comprobante,fecha:new Date().toISOString()}
 if(p.estado==='Cancelado')p.devolver=true
}
const anotarPago=(p,resultado,ahora=Date.now())=>p.intentos.push({numero:p.numero,total:p.total,fecha:new Date(ahora).toISOString(),...(p.transferencia&&{comprobante:p.transferencia.comprobante}),resultado})
function verificar(p,llego,ahora=Date.now()){
 exigir(p.estado==='Pendiente','Este pedido ya no espera un pago.')
 exigir(llego||p.transferencia,'Este pedido no tiene una transferencia por verificar.')
 anotarPago(p,!llego?'Transferencia no encontrada':p.transferencia?'Transferencia recibida':'Pago registrado por el taller',ahora)
 if(llego){p.estado='Recibido';p.pagado=true}
 else{
  delete p.transferencia
  // Tiempo para corregir el número antes de perder la reserva.
  prorrogar(p,ahora)
 }
}
// Con dinero ya enviado, cancelar exige hablar con el taller para la devolución.
const cancelable=(p,vendedora)=>activo(p)&&(vendedora||!p.pagado&&!p.transferencia&&['Pendiente','Recibido'].includes(p.estado))
const siguiente={Recibido:'En preparación','En preparación':'Listo',Listo:'Entregado'}
function avanzar(s,p,cancelar=false){
 exigir(activo(p)&&(cancelar||siguiente[p.estado]),'Este pedido ya cambió de etapa.')
 if(cancelar&&(p.pagado||p.transferencia))p.devolver=true
 p.estado=cancelar?'Cancelado':siguiente[p.estado]
 if(p.estado==='Entregado')for(const l of p.lineas)s.stock[l.id]-=l.unidades
}
// Un toque equivocado se corrige volviendo a la etapa anterior.
const anterior={'En preparación':'Recibido',Listo:'En preparación',Entregado:'Listo'}
// Un pago anotado en el pedido equivocado también se corrige; el simulado de la demostración, no.
const anteriorDe=p=>p.olvidado?undefined:p.estado==='Recibido'?p.pagado?'Pendiente':undefined:anterior[p.estado]
function deshacer(s,p,ahora=Date.now()){
 const va=anteriorDe(p)
 exigir(va,'Este pedido no puede volver atrás.')
 if(va==='Pendiente'){anotarPago(p,'Pago anulado por el taller',ahora);delete p.pagado;prorrogar(p,ahora)}
 if(p.estado==='Entregado')for(const l of p.lineas)s.stock[l.id]+=l.unidades
 p.estado=va
}
// El pago llegó tarde: si todavía hay piezas, el pedido sigue donde quedó.
function reactivar(s,p,ahora=Date.now()){
 exigir(p.estado==='Cancelado'&&p.devolver,'Este pedido no se puede reactivar.')
 for(const l of p.lineas)exigir(cantidad(p.lineas,l.id)<=libre(s,l.id),`Ya no hay unidades de ${l.nombre??lista(s)[l.id].nombre}. Suma existencias o devuelve el dinero.`)
 p.estado=p.pagado?'Recibido':'Pendiente'
 delete p.devolver;delete p.motivo;prorrogar(p,ahora)
}
// El pedido ya estaba cancelado y el dinero nunca llegó: no hay nada que devolver.
function descartar(p,ahora=Date.now()){
 exigir(p.estado==='Cancelado'&&p.devolver&&!p.pagado&&p.transferencia,'Este pedido no tiene una transferencia por verificar.')
 anotarPago(p,'Transferencia no encontrada',ahora)
 delete p.transferencia;delete p.devolver
}
function devolver(p){
 exigir(p.estado==='Cancelado'&&p.devolver,'Este pedido no tiene una devolución pendiente.')
 p.devolver=false;p.devuelto=new Date().toISOString()
}
// Derecho a borrar los datos: el pedido se conserva para las cuentas, sin nada que identifique a la persona.
function olvidar(p){
 exigir(!activo(p)&&!p.devolver,'Termina o cancela el pedido antes de borrar sus datos.')
 p.datos={...p.datos,nombre:'Datos borrados',tel:'',nota:'',direccion:''}
 for(const l of p.lineas)l.texto=''
 delete p.transferencia
 for(const i of p.intentos)delete i.comprobante
 p.olvidado=true
}

function centavos(v,min,max,msg){
 const t=String(v??'').trim().replace(/^\$\s*/,'').replace(',','.')
 exigir(/^\d{1,5}(\.\d{1,2})?$/.test(t),msg)
 const n=Math.round(Number(t)*100)
 exigir(n>=min&&n<=max,msg)
 return n
}
function revisarCuenta(d){
 const c=Object.fromEntries(['banco','tipo','numero','titular','cedula'].map(k=>[k,typeof d?.[k]==='string'?d[k].replace(/\s+/g,' ').trim():'']))
 c.numero=c.numero.replace(/[ -]/g,'');c.cedula=c.cedula.replace(/[ -]/g,'')
 exigir(c.banco.length>=3&&c.banco.length<=40,'Escribe el nombre del banco o cooperativa.')
 exigir(['Ahorros','Corriente'].includes(c.tipo),'Elige el tipo de cuenta.')
 exigir(/^\d{6,20}$/.test(c.numero),'El número de cuenta lleva solo números, entre 6 y 20.')
 exigir(c.titular.length>=3&&c.titular.length<=70,'Escribe el nombre del titular.')
 exigir(/^\d{10}(\d{3})?$/.test(c.cedula),'La cédula tiene 10 números y el RUC 13.')
 return c
}
function revisarTaller(d){
 const w=telefono(d?.whatsapp),dias=Number(d?.dias)
 exigir(/^[1-9]\d{9,14}$/.test(w),'Escribe el WhatsApp del taller, por ejemplo 099 123 4567.')
 exigir(Number.isInteger(dias)&&dias>=1&&dias<=90,'Los días de preparación van de 1 a 90.')
 return {responsable:escrito(d,'responsable',3,80,'Escribe tu nombre o el del negocio.'),whatsapp:w,
  direccion:escrito(d,'direccion',5,140,'Escribe la dirección donde se retiran los pedidos.'),
  horario:escrito(d,'horario',3,100,'Escribe el horario de retiro.'),
  envio:centavos(d?.envio,0,10000,'Escribe el costo de envío, por ejemplo 2.00.'),
  zona:escrito(d,'zona',3,60,'Escribe hasta dónde haces entregas.'),dias}
}
// Una pieza por categoría visible: «joyeros» y «Joyeros» son la misma, y «Casitas» se enseña como «Casas de pájaros».
const rotulo=c=>c==='Casitas'?'Casas de pájaros':c
function categoriaDe(c,otras,propia){
 const misma=otras.find(p=>slug(rotulo(p.categoria))===slug(rotulo(c)))
 return misma?misma.categoria:propia&&rotulo(propia)===c?propia:c
}
const huellaPieza=p=>JSON.stringify([p.nombre,p.categoria,p.precio,p.medida,p.descripcion,p.visible,p.fotos[0]?.src??p.fotos[0]])
function revisarPieza(d){
 exigir(/^[\p{L}\d][\p{L}\d ,.&'-]*$/u.test(String(d?.categoria??'').trim()),'La categoría lleva solo letras, números y espacios.')
 exigir(!['todo','todos'].includes(slug(String(d.categoria))),'Elige otro nombre para la categoría.')
 exigir(slug(String(d?.nombre??'')),'El nombre necesita letras o números.')
 return {nombre:escrito(d,'nombre',3,40,'El nombre va de 3 a 40 letras.'),categoria:escrito(d,'categoria',3,24,'La categoría va de 3 a 24 letras.'),
  precio:centavos(d?.precio,50,999999,'Escribe el precio, por ejemplo 20.50.'),
  medida:escrito(d,'medida',2,40,'Escribe las medidas, por ejemplo 24 cm de alto.'),
  descripcion:escrito(d,'descripcion',10,300,'La descripción va de 10 a 300 letras.'),visible:d?.visible===true}
}
if(typeof module!=='undefined')module.exports={piezas,inicial,taller,slug,hoy,activo,cantidad,libre,reserva,subtotal,envio,telefono,ajustar,agregar,pedir,vencido,caducar,probar,avanzar,cancelable,avisar,avisable,norma,verificar,anteriorDe,deshacer,reactivar,devolver,descartar,rotulo,categoriaDe,huellaPieza,olvidar,revisarCuenta,revisarTaller,revisarPieza,HORAS_RESERVA}
;
// Iconos propios de Lolarte. Retícula de 24, trazo recto de 1.5 y la casita como motivo.
// Cada parte del dibujo es un hijo directo para poder animarla por separado.
const iconos={
 inicio:'<path d="M2.5 11.5 12 3l9.5 8.5"/><path d="M5.5 9.2v11.3h13V9.2"/><circle cx="12" cy="13.6" r="2.3"/>',
 categorias:'<path d="M12 21.5V9"/><path d="M12 17c-4.3 0-7-2.7-7-7.2 4.4 0 7 2.8 7 7.2Z"/><path d="M12 12c0-4.9 2.6-8 7.5-8.5 0 5-2.9 8.5-7.5 8.5Z"/>',
 cesta:'<path d="M7.5 10C7.5 5.7 9.3 3 12 3s4.5 2.7 4.5 7"/><path d="M2.8 10h18.4L19 20.5H5Z"/><path d="M9.5 13.5V17"/><path d="M14.5 13.5V17"/>',
 perfil:'<circle cx="12" cy="7.5" r="4"/><path d="M4 21c0-4.4 3.3-7 8-7s8 2.6 8 7"/>',
 menu:'<path d="M1 8.5h22"/><path d="M1 15.5h22"/>',
 buscar:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.3 15.3 6 6"/>',
 favoritos:'<path d="M12 20.5 3.9 12.3C1.7 10 2.2 6.4 4.7 4.9 7.2 3.4 10.4 4.3 12 7c1.6-2.7 4.8-3.6 7.3-2.1 2.5 1.5 3 5.1.8 7.4Z"/>',
 pedidos:'<path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21Z"/><path d="M8.7 8.5h6.6"/><path d="M8.7 12.5h6.6"/>',
 panel:'<path d="M4.2 10v10.5h15.6V10"/><path d="M4 3.5h16l2 6.5H2Z"/><path d="M9.7 20.5V14h4.6v6.5"/>',
 inventario:'<path d="M3 3v18.5M21 3v18.5M3 11h18M3 19.5h18"/><path d="M6.3 5.8h5V11h-5Z"/><path d="M13 13.8h4.7v5.7H13Z"/>',
 ar:'<path d="M3 8V3h5"/><path d="M16 3h5v5"/><path d="M21 16v5h-5"/><path d="M8 21H3v-5"/><path d="m7.3 12.8 4.7-4 4.7 4M9 11.7v4.8h6v-4.8"/>',
 flecha:'<path d="M2.5 12h18"/><path d="m14.5 6 6 6-6 6"/>',
 cerrar:'<path d="m5 5 14 14"/><path d="M19 5 5 19"/>',
 mas:'<path d="M12 5v14"/><path d="M5 12h14"/>',
 menos:'<path d="M5 12h14"/>',
 ordenar:'<path d="M7 4v15.5M3.5 16 7 19.5l3.5-3.5"/><path d="M17 20V4.5M13.5 8 17 4.5 20.5 8"/>',
 recordar:'<path d="M12 4.5v-2"/><path d="M6 17v-6.5c0-3.6 2.5-6 6-6s6 2.4 6 6V17l2 1.8H4Z"/><path d="M10 21.7h4"/>',
 repetir:'<path d="M4.5 12a7.5 7.5 0 1 0 2.6-5.7"/><path d="M7 2.3v4.2h4.2"/>',
 mensaje:'<path d="M3.5 4.5h17v12h-9l-5 4v-4h-3Z"/>',
 editar:'<path d="m4.5 19.5 1-4.5L16 4.5l3.5 3.5L9 18.5Z"/><path d="m13.5 7 3.5 3.5"/>',
 camara:'<path d="M3.5 7.5h4l2-3h5l2 3h4v12h-17Z"/><circle cx="12" cy="13" r="3.5"/>',
 ayuda:'<path d="M8.5 9a3.5 3.5 0 1 1 5 3.1c-1 .5-1.5 1.1-1.5 2.4"/><path d="M12 18v1"/>',
 privacidad:'<path d="M5.5 10.5h13v10h-13Z"/><path d="M8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3"/>',
 descargar:'<path d="M12 3.5v12M7.7 11.2 12 15.5l4.3-4.3"/><path d="M5 16.5v4h14v-4"/>',
 ajustes:'<path d="M3.5 7.5h9M17 7.5h3.5M3.5 16.5H7M11.5 16.5h9"/><circle cx="14.7" cy="7.5" r="2.2"/><circle cx="9.2" cy="16.5" r="2.2"/>',
 copiar:'<path d="M8.5 8.5h11v11h-11Z"/><path d="M15.5 8.5v-4h-11v11h4"/>',
 compartir:'<path d="M12 15.5v-12M7.7 7.5 12 3.2l4.3 4.3"/><path d="M5 11.5v9h14v-9"/>',
 taller:'<path d="M2.5 11 12 3.5 21.5 11"/><path d="M5.5 9v11.5h13V9"/><path d="M9.7 20.5V14h4.6v6.5"/>',
 entrega:'<path d="M1.5 6H14v11H1.5Z"/><path d="M14 10h4.5l4 3.8V17H14"/><circle cx="6.5" cy="18.5" r="2"/><circle cx="17.8" cy="18.5" r="2"/>',
 listo:'<path d="m4 12.5 5.5 5.5L20.5 6.5"/>',
 pausa:'<path d="M8 5v14"/><path d="M16 5v14"/>',
 play:'<path d="M7 4.5 19.5 12 7 19.5Z"/>'
}
if(typeof module!=='undefined')module.exports=iconos
;
const fotos={"0":{"src":"m/0-1500.d2dca45a.webp","w":1500,"h":916,"set":"m/0-1500.d2dca45a.webp 1500w, m/0-1200.c673869c.webp 1200w, m/0-900.e226888f.webp 900w, m/0-600.148d8fd0.webp 600w, m/0-320.9115e042.webp 320w"},"1":{"src":"m/1-630.ef6b9b53.webp","w":630,"h":464,"set":"m/1-630.ef6b9b53.webp 630w, m/1-320.55d79656.webp 320w"},"2":{"src":"m/2-629.a309ea9a.webp","w":629,"h":464,"set":"m/2-629.a309ea9a.webp 629w, m/2-320.3193afeb.webp 320w"},"3":{"src":"m/3-630.c6fbba04.webp","w":630,"h":464,"set":"m/3-630.c6fbba04.webp 630w, m/3-320.c15ac755.webp 320w"},"room":{"src":"m/room-900.e03cd337.webp","w":900,"h":1051,"set":"m/room-900.e03cd337.webp 900w, m/room-600.994f03db.webp 600w"},"logo":{"src":"m/logo-264.188504a6.webp","w":264,"h":116},"c0":{"src":"m/c0-256.24fd9036.webp","w":256,"h":255},"c1":{"src":"m/c1-256.cc423e77.webp","w":256,"h":255},"c2":{"src":"m/c2-256.922921fb.webp","w":256,"h":256},"c3":{"src":"m/c3-256.445e4925.webp","w":256,"h":256},"c4":{"src":"m/c4-256.5bd57b4f.webp","w":256,"h":255},"c5":{"src":"m/c5-256.7919739e.webp","w":256,"h":255},"v0":{"src":"m/v0-430.e17aee7e.webp","w":430,"h":300,"set":"m/v0-430.e17aee7e.webp 430w, m/v0-220.532d433e.webp 220w"},"v1":{"src":"m/v1-430.3b4afa01.webp","w":430,"h":300,"set":"m/v1-430.3b4afa01.webp 430w, m/v1-220.23789f39.webp 220w"},"v2":{"src":"m/v2-430.899472b1.webp","w":430,"h":300,"set":"m/v2-430.899472b1.webp 430w, m/v2-220.c4c420cd.webp 220w"},"v3":{"src":"m/v3-430.f12d6a1e.webp","w":430,"h":301,"set":"m/v3-430.f12d6a1e.webp 430w, m/v3-220.8ce875a9.webp 220w"}}
;
// Vistas: del estado al HTML, sin tocar el navegador.
// El servidor las usa para enviar la página ya pintada y el teléfono para seguir desde ahí.
const ico=k=>`<svg class="icon" data-icon="${k}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${iconos[k]}</svg>`
const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const dinero=n=>'$'+(n/100).toFixed(2)
const tres=n=>String(n).padStart(3,'0')
const plural=(n,uno,varios)=>n+' '+(n===1?uno:varios)

let s=inicial(),page='inicio',cat='Todos',sort='',query=''
// «registrando»: la vendedora anota una venta hecha en persona, con un carrito aparte del suyo.
let remoto=false,vendedora=false,persist=true,registrando=false
let config={demo:true,abierta:true,estrenada:true,cobra:false,taller:null}
let medios=typeof fotos==='undefined'?{}:fotos
// Los pedidos de este teléfono tardan en llegar o pueden fallar: '', 'cargando' o 'falla'.
let porTraer=''
const datosTaller=()=>config.taller||taller
// La simulación de pagos existe solo en la demostración y se apaga al configurar una cuenta.
const simula=()=>config.demo&&!(remoto?config.cobra:s.cuenta)
function poner(o){
 if(o.piezas)piezas.splice(0,piezas.length,...o.piezas)
 if(o.medios)medios=o.medios
 if(o.config)config=o.config
 if(o.s)s=o.s
 if('remoto' in o)remoto=o.remoto
 if('vendedora' in o)vendedora=o.vendedora
 if('porTraer' in o)porTraer=o.porTraer
 if(o.lugar)({page,cat,query}=o.lugar)
}

// Direcciones
const ORDEN=['Navidad','Mesas giratorias','Joyeros','Casitas','Charoles','Hueveras']
const visibles=()=>piezas.filter(p=>p.visible)
const categorias=()=>{const hay=[...new Set(visibles().map(p=>p.categoria))];return [...ORDEN.filter(c=>hay.includes(c)),...hay.filter(c=>!ORDEN.includes(c))]}
const RUTAS={inicio:'/',categorias:'/categorias',favoritos:'/favoritos',perfil:'/perfil',pedidos:'/pedidos',ayuda:'/ayuda',privacidad:'/privacidad',panel:'/taller',inventario:'/taller/piezas',cobros:'/taller/cobros',ajustes:'/taller/ajustes'}
const PRIVADAS=['favoritos','perfil','pedidos','panel','inventario','cobros','ajustes']
const enTaller=()=>['panel','inventario','cobros','ajustes'].includes(page)
function direccionDe({page='inicio',cat='Todos',query='',pieza}){
 if(piezas[pieza])return '/pieza/'+piezas[pieza].ruta
 if(query)return '/buscar?q='+encodeURIComponent(query)
 if(page==='inicio'&&cat!=='Todos')return '/categoria/'+slug(rotulo(cat))
 return RUTAS[page]||'/'
}
function interpretar(ruta,busqueda=''){
 const lugar={page:'inicio',cat:'Todos',query:''},fija=Object.keys(RUTAS).find(k=>RUTAS[k]===ruta)
 if(fija)return {...lugar,page:fija}
 if(ruta==='/buscar')return {...lugar,query:(new URLSearchParams(busqueda).get('q')||'').trim().slice(0,60).replace(/[\ud800-\udbff]$/,'')}
 const [,tipo,nombre,sobra]=ruta.split('/')
 if(sobra!==undefined)return null
 if(tipo==='pieza'){const p=visibles().find(p=>p.ruta===nombre);return p?{...lugar,pieza:p.id}:null}
 if(tipo==='categoria'){const c=categorias().find(c=>slug(rotulo(c))===nombre);return c?{...lugar,cat:c}:null}
 return null
}
const NOMBRES={categorias:'Categorías',favoritos:'Favoritos',perfil:'Mi perfil',pedidos:'Mis pedidos',ayuda:'Cómo comprar',privacidad:'Privacidad',panel:'Panel de vendedora',inventario:'Piezas del taller',cobros:'Cobros',ajustes:'Ajustes del taller',perdida:'Página no encontrada'}
function tituloDe({page,cat='Todos',query='',pieza}){
 const t=piezas[pieza]?.nombre||(query?'Buscar «'+query+'»':cat!=='Todos'?rotulo(cat):NOMBRES[page])
 return t?t+' · Lolarte en Casa':'Lolarte en Casa · Artesanía de madera pintada a mano en Cuenca'
}

// Piezas sueltas de interfaz
// El texto del botón rueda al pulsarlo. La copia es decorativa y vive en CSS.
const rueda=t=>`<span class="rueda" data-t="${t}"><span>${t}</span></span>`
const dentro=(t,c)=>/\b(primary|olive|link)\b/.test(c)&&!t.includes('<')?rueda(t):t
const btn=(a,t,c='',attrs='')=>`<button type="button" data-a="${a}" class="${c}" ${attrs}>${dentro(t,c)}</button>`
// Con direcciones propias, un enlace de verdad: se abre en otra pestaña, se copia y funciona sin JavaScript.
const enlace=(lugar,a,t,c='',attrs='')=>remoto?`<a href="${esc(direccionDe(lugar))}" data-a="${a}" class="${c}" ${attrs}>${dentro(t,c)}</a>`:btn(a,t,c,attrs)
const irA=(k,t,c,attrs)=>enlace({page:k},k,t,c,attrs)
const wa=(numero,texto,t,c='olive')=>`<a class="${c}" href="https://wa.me/${numero}?text=${encodeURIComponent(texto.toWellFormed?.()??texto)}" target="_blank" rel="noopener">${t}</a>`
// Títulos en dos líneas, la segunda hacia la derecha. Cada línea tiene su ventana de entrada.
function lineasDe(t){
 const w=t.split(' ')
 if(w.length<2)return [t]
 const u=w.pop()
 return [w.join(' '),u]
}
const titular=(t,tag='h1',attrs='')=>`<${tag} class="titular" ${attrs}>${lineasDe(t).map(l=>`<span class="l"><span>${esc(l)}</span></span>`).join(' ')}</${tag}>`
const nota=t=>`<small class="nota">(${t})</small>`
const sello=(t,caption)=>`<div class="sello">${titular(t)}${nota(caption)}</div>`

// Fotos. En la web hay varios tamaños y el teléfono descarga solo el que necesita.
const TAM={portada:'(min-width:820px) 60vw, 160vw',previa:'(min-width:820px) 26vw, 60vw',tarjeta:'(min-width:820px) 60vw, 74vw',ficha:'(min-width:580px) 520px, 100vw',mini:'96px',disco:'(min-width:820px) 520px, 74vw'}
function img(k,c='',alt='',tam='mini',ya=false){
 const m=typeof k==='object'?k:medios[k]
 if(!m)return '<span class="sinfoto">Foto no disponible</span>'
 if(typeof m==='string')return `<img class="${c}" src="${m}" alt="${esc(alt)}" draggable="false" decoding="async">`
 return `<img class="${c}" src="${m.src}" ${m.set?`srcset="${m.set}" sizes="${TAM[tam]}"`:''} width="${m.w}" height="${m.h}" alt="${esc(alt)}" draggable="false" ${ya?'fetchpriority="high"':'loading="lazy" decoding="async"'}>`
}
const dibujo=(id,tam,ya)=>img(piezas[id].fotos[0],piezas[id].redonda?'redonda':'','',tam,ya)
const lienzo=h=>`<span class="lienzo">${h}</span>`
const tonos=['bosque','teja','pizarra','miel']
const tonoDe=p=>tonos[(p.id+(p.redonda?1:0))%4]
const caraDe=c=>c==='Casitas'&&medios.c3&&piezas.some(p=>p.categoria===c&&typeof p.fotos[0]==='string')?'c3':visibles().find(p=>p.categoria===c).fotos[0]

function vistaNav(){
 const n=s.carrito.reduce((a,b)=>a+b.unidades,0)
 const actual=k=>page===k||k==='perfil'&&PRIVADAS.includes(page)
 const boton=(k,t,mas='')=>[k,`<span class="ic">${ico(k)}${mas}</span>${t}`,'',actual(k)?'aria-current="page"':'']
 return irA(...boton('inicio','Inicio'))+irA(...boton('categorias','Categorías'))+
  btn('cesta',`<span class="ic">${ico('cesta')}${n?`<b aria-hidden="true">${n}</b>`:''}</span>Carrito${n?`<span class="oculto">, ${plural(n,'unidad','unidades')}</span>`:''}`,'','aria-haspopup="dialog"')+
  irA(...boton('perfil','Mi perfil'))
}
const vistaAcciones=()=>btn('buscar',ico('buscar'),'round','aria-label="Buscar"')+irA('favoritos',ico('favoritos'),'round','aria-label="Favoritos"')+btn('menu',ico('menu'),'round menu','aria-label="Abrir menú" aria-haspopup="dialog"')
function vistaPie(){
 const t=config.taller
 return `<p>Lolarte en Casa<br>Cuenca, Ecuador</p>
 <div class="pieEnlaces">${irA('ayuda','Cómo comprar','texto')}${irA('privacidad','Privacidad','texto')}${irA('panel','Acceso del taller','texto')}${t?wa(t.whatsapp,'Hola, vi una pieza en Lolarte en Casa y tengo una pregunta.','WhatsApp','texto'):''}</div>
 <div><small id="modo">${config.demo?'Demostración · Sin cobros reales':t?esc(t.direccion)+' · '+esc(t.horario):'Artesanía en madera'}</small>${config.demo?'<small>Imágenes de referencia y datos de ejemplo</small>':''}</div>`
}

function corazon(id){
 const on=s.favoritos.includes(id)
 return btn('fav:'+id,ico('favoritos'),'heart',`aria-label="Favorito, ${esc(piezas[id].nombre)}" aria-pressed="${on}"`)
}

// Portada: hasta cuatro piezas de foto rectangular
let protagonista=0,pausa=false,heroes=[]
const vuelta=x=>(x+heroes.length)%heroes.length
const capas=(activa,tam,ya)=>heroes.map((id,i)=>`<span class="capa${i===activa?' activa':''}" data-capa="${i}">${dibujo(id,tam,ya&&i===activa)}</span>`).join('')
function portada(){
 heroes=visibles().filter(p=>!p.redonda).slice(0,4).map(p=>p.id)
 if(!heroes.length)return ''
 protagonista%=heroes.length
 const p=piezas[heroes[protagonista]],varias=heroes.length>1,lugar={pieza:p.id}
 // Las fotos que aún no se ven esperan a que la página termine de cargar.
 return `<section class="hero frio" aria-label="Piezas destacadas" ${varias?'aria-roledescription="carrusel"':''} data-tono="${tonos[protagonista%4]}">
 <div class="portada">
 <div class="copy">${titular(p.nombre)}${nota(esc(p.medida))}</div>
 <div class="escena"><div class="fotos">${capas(protagonista,'portada',true)}</div>
 ${enlace(lugar,'pieza:'+p.id,'','abrirFoto','aria-hidden="true" tabindex="-1"')}${varias?btn('siguiente',capas(vuelta(protagonista+1),'previa'),'previa','aria-hidden="true" tabindex="-1"'):''}
 </div>
 <div class="base">
 <p class="serie"><span class="contador">${tres(p.id+1)}</span><span class="precio">${dinero(p.precio)}</span></p>
 ${enlace(lugar,'pieza:'+p.id,'Ver pieza','link',`aria-label="Ver pieza, ${esc(p.nombre)}"`)}
 ${varias?`<div class="mandos">${btn('anterior',ico('flecha'),'round anterior','aria-label="Pieza anterior"')}${btn('pausa',ico(pausa?'play':'pausa'),'round pausa',`aria-label="${pausa?'Reproducir':'Pausar'} galería"`)}${btn('siguiente',ico('flecha'),'round siguiente','aria-label="Pieza siguiente"')}</div>`:''}
 </div>
 </div>
 </section>`
}
function vacio(t,a,b){
 const trio=visibles().filter(p=>!p.redonda).slice(0,3)
 return `<div class="vacio">${trio.length===3?`<div class="cruce" aria-hidden="true">${trio.map(p=>dibujo(p.id,'tarjeta')).join('')}</div>`:''}<p>${t}</p>${irA(a,b,'primary')}</div>`
}
function colecciones(){
 const cs=categorias()
 return sello('Nuestras categorías',plural(visibles().length,'pieza','piezas'))+`<div class="colecciones">${cs.map((k,i)=>
  enlace({cat:k},'cat:'+esc(k),`${titular(rotulo(k),'span')}${nota(plural(visibles().filter(p=>p.categoria===k).length,'pieza','piezas'))}
  <span class="disco">${img(caraDe(k),'','','disco',i===0)}</span>
  <span class="pastilla" aria-hidden="true">${rueda('Ver piezas')}</span><span class="numero" aria-hidden="true">${tres(i+1)}</span>`,'coleccion',`data-tono="${tonos[i%4]}"`)).join('')}</div>`
}
function tarjetas(items){
 let suelta=0
 return items.map((p,i)=>{
  const {id,nombre,precio,redonda}=p
  // Las piezas redondas van en pareja. La que queda sola ocupa el ancho completo.
  const sola=redonda&&!suelta&&!items[i+1]?.redonda
  suelta=redonda&&!sola?1-suelta:0
  return `<article class="${redonda?'plato'+(sola?' sola':''):'larga'}" data-tono="${tonoDe(p)}">
 ${enlace({pieza:id},'pieza:'+id,`<span class="foto">${lienzo(dibujo(id,'tarjeta'))}</span><span class="info"><small aria-hidden="true">${tres(id+1)}</small><strong>${esc(nombre)}</strong> <span class="precio">${dinero(precio)}</span>${libre(s,id)>0?'':' <small>Agotado</small>'}</span>`,'product')}
 ${corazon(id)}</article>`}).join('')
}
// La búsqueda ignora tildes, plurales y palabras de relleno.
const normalizar=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const raices=v=>normalizar(v).split(/[^a-z0-9]+/).filter(w=>w&&!['de','del','la','el','los','las','con','para','y','en','un','una'].includes(w)).map(w=>w.length>4?w.replace(/(es|s)$/,''):w.length>3?w.replace(/s$/,''):w)
const OTRAS={bandeja:'charol',pajarera:'casita',comedero:'casita',casa:'casita',flor:'floral',florale:'floral',alhajero:'joyero',caja:'joyero',regalo:'pintada',adorno:'navidad',centro:'mesa'}
// Una letra de más, de menos o cambiada no debería dejar a nadie sin resultados.
function parecidas(a,b){
 if(a[0]!==b[0]&&a.slice(1)!==b.slice(1)||Math.abs(a.length-b.length)>1)return false
 let i=0;while(i<a.length&&a[i]===b[i])i++
 return a.slice(i+1)===b.slice(i+1)||a.slice(i)===b.slice(i+1)||a.slice(i+1)===b.slice(i)
}
function encuentra(p,q){
 const palabras=raices([p.nombre,p.categoria,rotulo(p.categoria),p.descripcion].join(' '))
 return raices(q).every(w=>palabras.some(x=>x.includes(w)||x.includes(OTRAS[w]||w)||w.length>4&&parecidas(w,x)))
}
function catalogo(){
 const home=page==='inicio'
 const items=visibles().filter(p=>home?(cat==='Todos'||p.categoria===cat)&&encuentra(p,query):s.favoritos.includes(p.id))
 if(sort)items.sort((a,b)=>(a.precio-b.precio)*Number(sort))
 const orden=`<label class="sort">${ico('ordenar')}<span aria-hidden="true">${sort==='1'?'Menor precio':sort==='-1'?'Mayor precio':'Ordenar'}</span><select aria-label="Ordenar" id="orden"><option value="">Destacados</option><option value="1" ${sort==='1'?'selected':''}>Menor precio</option><option value="-1" ${sort==='-1'?'selected':''}>Mayor precio</option></select></label>`
 if(!home)return sello('Piezas guardadas','tus favoritos')+(items.length?`<div class="row cabeza">${nota(plural(items.length,'pieza','piezas'))}${orden}</div><div class="grid">${tarjetas(items)}</div>`:vacio('Toca el corazón de una pieza para guardarla aquí.','inicio','Explorar piezas'))
 const todo=cat==='Todos'&&!query,titulo=query?'Resultados':todo?'Piezas del taller':rotulo(cat)
 return `${todo?portada():''}
 <section class="tienda" id="tienda" aria-label="Tienda">
 <form class="search" role="search" action="/buscar">${ico('buscar')}<input id="q" name="q" type="search" enterkeyhint="search" aria-label="Buscar piezas" placeholder="¿Qué deseas para tu hogar?" value="${esc(query)}" maxlength="60" autocomplete="off"><button class="round" aria-label="Buscar">${ico('flecha')}</button></form>
 <div class="tabs" role="group" aria-label="Categorías">${btn('limpiar','Todo','tab',`aria-pressed="${todo}"`)}${categorias().map(k=>btn('cat:'+esc(k),esc(rotulo(k)),'tab',`aria-pressed="${cat===k}"`)).join('')}</div>
 <div class="cabeza" id="coleccion">${titular(titulo,todo&&heroes.length?'h2':'h1')}<div class="row">${nota(query?plural(items.length,'pieza','piezas')+' para «'+esc(query)+'»':plural(items.length,'pieza','piezas'))}${items.length>1?orden:''}</div></div>
 ${items.length?`<div class="grid">${tarjetas(items)}</div>`:`<div class="vacio"><p>No encontramos piezas con «${esc(query)}». Prueba con otra palabra o mira todo el taller.</p>${btn('limpiar','Ver todo','primary')}</div>`}
 </section>${todo?relato():''}`
}
function relato(){
 return `<section class="relato">${titular('Decora sin dudas','h2')}
 <div class="foto">${lienzo(img('v0','','Casita rústica vista de lado, con el techo rojo','tarjeta'))}</div>
 <h3>Con arte<br>hecho a mano</h3>
 <p>Pide tu pieza con un nombre o con otros colores y recógela en el taller o recíbela en casa.</p>
 ${irA('categorias','Ver categorías','primary')}</section>`
}

// Hojas
const botonCerrar=()=>btn('cerrar',ico('cerrar'),'round','aria-label="Cerrar"')
const hoja=(t,cuerpo,cierre=botonCerrar())=>`<div class="row top"><h2 id="titulo" tabindex="-1">${t}</h2>${cierre}</div>${cuerpo}<p role="alert"></p><p class="voz oculto" aria-live="polite"></p>`
let vista=0,personal=''
const galeriaDe=p=>p.fotos.length>1?p.fotos.map(k=>[k,'']):p.redonda?[[p.fotos[0],'']]:[[p.fotos[0],''],[p.fotos[0],'zoom']]
const cerrada=()=>config.abierta||registrando?'':config.estrenada?'En pausa por ahora':'Aún no recibimos pedidos'
function botonAnadir(id){
 const hay=libre(s,id),queda=hay-cantidad(s.carrito,id)
 return !cerrada()?btn('add:'+id,queda>0?'Añadir · '+dinero(piezas[id].precio):hay>0?'Ya tienes todas en el carrito':'Agotado','primary wide',queda>0?'':'disabled'):btn('add:'+id,cerrada(),'primary wide','disabled')
}
function cuerpoFicha(id){
 const p=piezas[id],hay=libre(s,id),galeria=galeriaDe(p),t=datosTaller()
 return `<div class="principal foto ${p.redonda?'medallon':''}" data-tono="${tonoDe(p)}">${img(galeria[vista][0],galeria[vista][1],p.nombre,'ficha',true)}</div>
 <div class="thumbs ${galeria.length===1?'unica':galeria.length===2?'dos':''}" role="group" aria-label="Fotos">${galeria.map(([k,z],i)=>btn('vista:'+id+':'+i,img(k,z),'',`aria-label="${z?'Ampliar detalle':'Foto '+(i+1)}" aria-pressed="${vista===i}"`)).join('')}</div>
 <div class="nombre">${titular(p.nombre,'h2')}</div>
 <div class="row compra"><span class="precio">${dinero(p.precio)}</span><span class="row">${btn('compartir:'+id,ico('compartir'),'round','aria-label="Compartir '+esc(p.nombre)+'"')}${corazon(id)}</span></div>
 <div class="datos">
 <p>${esc(p.descripcion)}</p>
 <dl><div><dt>Medidas</dt><dd>${esc(p.medida)}</dd></div><div><dt>Preparación</dt><dd>${plural(t.dias,'día','días')}</dd></div><div><dt>Disponibles</dt><dd>${hay>0?hay:'Agotado'}</dd></div></dl>
 <label>Personalización opcional<input id="texto" maxlength="24" placeholder="Un nombre o un color" value="${esc(personal)}" autocomplete="off" enterkeyhint="done"></label>
 ${tieneEscena(p)?btn('casa:'+id,'Ver en un ambiente','olive wide'):''}</div>
 <div class="pieFicha">${botonAnadir(id)}</div>`
}
// Solo la casita rústica tiene un montaje propio. Si cambia su foto, la escena deja de corresponderle.
const tieneEscena=p=>p.fotos[0]==='0'
function cuerpoAmbiente(id){
 return `<div class="ambiente">${img('room','','Casita rústica sobre una repisa','ficha',true)}</div>
 <div class="nombre">${titular('En tu repisa','h2')}</div>
 <p>Imagen de ambiente: el tamaño no es exacto. Medida real: ${esc(piezas[id].medida)}.</p>${btn('volver:'+id,'Volver a la pieza','primary wide')}`
}
const nombreDe=l=>l.nombre??piezas[l.id].nombre
function lineas(ls,edit=false){
 return ls.map((l,i)=>`<div class="line" data-pieza="${l.id}"><div class="mini">${dibujo(l.id)}</div><div class="grow"><strong>${esc(nombreDe(l))}</strong>
 ${l.texto?'<small>«'+esc(l.texto)+'»</small>':''}
 ${edit?`<div class="step">${btn('menos:'+i,ico('menos'),'',`aria-label="Quitar una unidad de ${esc(nombreDe(l))}"`)}<span>${l.unidades}</span>${btn('mas:'+i,ico('mas'),'',`aria-label="Añadir una unidad de ${esc(nombreDe(l))}"`)}</div>`:`<small>${plural(l.unidades,'unidad','unidades')}</small>`}</div><b>${dinero(subtotal([l]))}</b></div>`).join('')
}
function cuerpoCesta(){
 if(!s.carrito.length)return vacio('Tu carrito está vacío.','inicio','Explorar piezas')
 const faltan=piezas.filter(p=>cantidad(s.carrito,p.id)>(p.visible?libre(s,p.id):0))
 return `<div class="carrito">${lineas(s.carrito,true)}</div><div class="row suma"><h3>Subtotal</h3><b>${dinero(subtotal(s.carrito))}</b></div>
 <p ${faltan.length?'class="alerta"':''}>${faltan.length?'Ya no hay tantas unidades de '+faltan.map(p=>esc(p.nombre)).join(', ')+'. Reduce la cantidad para continuar.':cerrada()?'El taller no recibe pedidos por ahora. Tu carrito queda guardado.':'Las piezas se reservan al confirmar el pedido.'}</p>
 ${btn('checkout','Continuar pedido','primary wide',faltan.length||cerrada()?'disabled':'')}`
}
const fechaLarga=(iso,hora=false)=>{
 const d=new Date(iso.length===10?iso+'T17:00:00Z':iso)
 return new Intl.DateTimeFormat('es-EC',{timeZone:'America/Guayaquil',day:'numeric',month:'long',...(hora?{hour:'numeric',minute:'2-digit',hour12:false}:{year:'numeric'})}).format(d)
}
const lugarRetiro=()=>config.taller?`${esc(config.taller.direccion)}<br>${esc(config.taller.horario)}`:'Taller de ejemplo · Cuenca'
const campoDireccion=(v='')=>`<label>Dirección completa<input name="direccion" maxlength="140" minlength="5" required autocomplete="street-address" placeholder="Sector, calle, número y referencia" enterkeyhint="next" value="${esc(v)}"></label><small>Entregamos en ${esc(datosTaller().zona)}. Para otro lugar, escríbenos antes de pagar.</small>`
function cuerpoPedido(b={}){
 const t=datosTaller(),base=subtotal(s.carrito),domicilio=b.modo==='Entrega',min=hoy(registrando?0:t.dias),propuesta=b.fecha>=min?b.fecha:hoy(t.dias)
 return `<div class="resumen">${lineas(s.carrito)}</div>${btn('cesta','Editar carrito','texto editar')}
 <form id="pedido">${titular(registrando?'Datos del cliente':'Tus datos','h3')}${simula()?'<small class="nota">(Demostración: usa solo datos ficticios)</small>':''}
 <div class="doble"><label>Nombres y apellidos<input name="nombre" required maxlength="70" autocomplete="name" autocapitalize="words" enterkeyhint="next" value="${esc(b.nombre||'')}"></label>
 <label>Celular<input name="tel" type="tel" required maxlength="24" minlength="7" pattern="[+ 0-9\\(\\)\\-]{7,}" title="Al menos 7 números" autocomplete="tel" inputmode="tel" enterkeyhint="next" placeholder="099 123 4567" value="${esc(b.tel||'')}"></label></div>
 <label>Observaciones opcionales<input name="nota" maxlength="150" placeholder="Un color, una ocasión…" enterkeyhint="next" value="${esc(b.nota||'')}"></label>
 <fieldset><legend>Forma de entrega</legend>
 <label class="opcion"><input type="radio" name="modo" value="Retiro" ${domicilio?'':'checked'}>${ico('taller')}<span>Retiro en taller<small>Gratis</small></span></label>
 <label class="opcion"><input type="radio" name="modo" value="Entrega" ${domicilio?'checked':''}>${ico('entrega')}<span>A domicilio<small>${t.envio?dinero(t.envio):'Gratis'} · ${esc(t.zona)}</small></span></label></fieldset>
 <div id="dom">${domicilio?campoDireccion(b.direccion):lugarRetiro()}</div>
 <label>Fecha de entrega${registrando?'':`<small>Desde el ${fechaLarga(min)}: preparamos tu pieza en ${plural(t.dias,'día','días')}</small>`}<input type="date" name="fecha" required min="${min}" max="${hoy(365)}" value="${esc(propuesta)}"></label>
 <div class="costes"><span>Subtotal ${dinero(base)}</span><span id="porte">${textoPorte(domicilio?'Entrega':'Retiro')}</span></div><div class="row suma" aria-live="polite"><h3>Total</h3><b id="total">${dinero(base+envio(domicilio?'Entrega':'Retiro',t))}</b></div>
 <button class="primary wide">${rueda(registrando?'Registrar pedido':'Confirmar pedido')}</button>
 <p class="nota">${registrando?'El pedido no caduca. Puedes registrar el pago enseguida.':'Pagas después, por transferencia. Usamos tus datos solo para este pedido.'}${remoto?' <a href="/privacidad" target="_blank">Privacidad</a>':''}</p></form>`
}
const textoPorte=modo=>modo==='Entrega'?(datosTaller().envio?'Envío '+dinero(datosTaller().envio):'Envío gratis'):'Retiro gratis'

// Pago
const noLlego=p=>(p.estado==='Pendiente'||p.estado==='Cancelado'&&avisable(p))&&!p.transferencia&&p.intentos.at(-1)?.resultado==='Transferencia no encontrada'
const cuentaEjemplo={banco:'Banco de ejemplo',tipo:'Ahorros',numero:'0000000000',titular:'Lolarte en Casa',cedula:'0000000000'}
const formularioComprobante=p=>`<form id="transferencia" data-numero="${p.numero}"><label>Número de comprobante<small>${p.transferencia?'Ya avisaste. Puedes corregir el número.':'Aparece en tu banco al terminar la transferencia'}</small><input name="comprobante" required minlength="4" maxlength="34" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="send" value="${esc(p.transferencia?.comprobante||'')}"></label>
 <button class="primary wide">${rueda(p.transferencia?'Corregir comprobante':'Ya transferí')}</button></form>`
const saludo=p=>`Hola, soy ${p.datos.nombre}. Hice el pedido #${p.numero} en Lolarte en Casa por ${dinero(p.total)}.`
function cuerpoPago(p){
 const c=s.cuenta||(simula()?cuentaEjemplo:null),demo=simula(),n=p.numero,ultimo=p.intentos.at(-1),t=config.taller
 if(p.estado==='Cancelado')return `<div class="nombre">${titular('Pedido #'+n,'h3')}</div>${noLlego(p)?`<p class="alerta">El taller no encontró la transferencia ${esc(ultimo.comprobante||'')}. Revisa el número y avísanos otra vez.</p>`:''}<p>Este pedido se canceló y tus piezas ya no están reservadas. Si transferiste ${dinero(p.total)}, escribe el comprobante: el taller reactivará el pedido o te devolverá el dinero.</p>${formularioComprobante(p)}${t?wa(t.whatsapp,saludo(p),'Escribir al taller','olive wide'):''}${btn('cerrar','Cerrar','texto wide')}`
 const fila=(t,v,copia)=>`<div><dt>${t}</dt><dd>${esc(v)}${copia===undefined?'':btn('copiar',ico('copiar'),'round',`aria-label="Copiar ${t.toLowerCase()}" data-copia="${esc(copia)}"`)}</dd></div>`
 return `<div class="pago"><span class="mini">${dibujo(p.lineas[0].id)}</span><div>${titular('Pedido #'+n,'h3')}<span class="precio">${dinero(p.total)}</span></div></div>
 ${noLlego(p)?`<p class="alerta">El taller no encontró la transferencia ${esc(ultimo.comprobante||'')}. Revisa el número y avísanos otra vez.</p>`:p.transferencia?`<p>Recibimos el comprobante <b>${esc(p.transferencia.comprobante)}</b>. El taller lo está verificando.</p>`:ultimo&&demo?'<p class="alerta">Simulación rechazada. Tu reserva sigue activa.</p>':''}
 ${demo?'<p class="alerta">Cuenta de ejemplo. No transfieras dinero.</p>':`<p>${p.transferencia||noLlego(p)?'':'Transfiere el valor exacto desde la app de tu banco o cooperativa.'}${p.vence&&!p.transferencia?` Tus piezas están reservadas hasta el <b>${fechaLarga(p.vence,true)}</b>.`:''}</p>`}
 ${c?`<dl class="cuenta">${fila('Banco',c.banco)}${fila('Cuenta',c.tipo+' · '+c.numero,c.numero)}${fila('Titular',c.titular)}${fila(c.cedula.length===13?'RUC':'Cédula',c.cedula,c.cedula)}${fila('Valor exacto',dinero(p.total),(p.total/100).toFixed(2))}${fila('Motivo','Lolarte '+n,'Lolarte '+n)}</dl>`:'<p>El taller te escribirá con los datos para el pago.</p>'}
 ${formularioComprobante(p)}
 <p class="nota">Empezamos tu pieza cuando el taller vea el dinero en su cuenta.</p>
 ${t?wa(t.whatsapp,saludo(p),'Escribir al taller','olive wide'):''}
 ${remoto?btn('guardarEnlace:'+n,'Guardar enlace del pedido','olive wide')+'<p class="nota">Tu pedido se ve solo en este navegador. Guarda el enlace para abrirlo en otro.</p>':''}
 ${btn('cerrar',p.transferencia?'Cerrar':'Pagar más tarde','texto wide')}
 ${demo&&!p.transferencia?`<details class="aparte"><summary>Probar sin transferir</summary><div>${btn('ok:'+n,'Simular aprobación','olive wide')}${btn('no:'+n,'Simular rechazo','olive wide')}</div></details>`:''}`
}
const ventas=()=>remoto?s.ventas||[]:s.pedidos
function cuerpoVerificar(p){
 const c=p.transferencia?.comprobante,usado=o=>norma(o.transferencia?.comprobante)===norma(c)||o.intentos.some(i=>norma(i.comprobante)===norma(c))
 const repetido=c&&(p.transferencia.repetidoEn||ventas().find(o=>o.numero!==p.numero&&usado(o))?.numero)
 return `<div class="nombre">${titular('¿Entraron '+dinero(p.total)+'?','h3')}</div>
 <p>${c?`${esc(p.datos.nombre)} avisó con el comprobante <b>${esc(c)}</b>. Búscalo en la app de tu banco: una captura de pantalla no es prueba de pago.`:'Este cliente todavía no avisó una transferencia. Regístralo solo si ya tienes el dinero.'}</p>
 ${repetido?`<p class="alerta">Ese comprobante ya aparece en el pedido #${repetido}.</p>`:''}
 ${btn('cobrado:'+p.numero,'Sí, ya lo recibí','primary wide',visto(p))}${c?btn('nollego:'+p.numero,'No ha llegado','olive wide',visto(p)):''}${btn('cerrar','Decidir después','texto wide')}`
}

// Pedidos
// El botón recuerda lo que la vendedora tenía delante. Si el pedido cambió, el servidor no aplica la orden.
const visto=p=>`data-desde="${p.estado}" data-comprobante="${esc(p.transferencia?.comprobante||'')}"`
const etapas=['Recibido','En preparación','Listo','Entregado']
const filtros={
 Todos:()=>true,'Por verificar':p=>p.estado==='Pendiente'&&!!p.transferencia,'Por pagar':p=>p.estado==='Pendiente'&&!p.transferencia,'En taller':p=>['Recibido','En preparación'].includes(p.estado),
 'Por entregar':p=>p.estado==='Listo',Entregados:p=>p.estado==='Entregado',Cancelados:p=>p.estado==='Cancelado'
}
let filtro='Todos',buscado=''
function coincide(p,q){
 // «099…» y «+593 99…» son el mismo celular. El nombre se encuentra por palabras, en cualquier orden.
 const n=normalizar(q).trim(),cifras=q.replace(/\D/g,''),sinPrefijo=v=>telefono(v).replace(/^(593|0)/,''),nombre=normalizar(p.datos.nombre),c=sinPrefijo(q)
 return !n||n.split(/\s+/).every(w=>nombre.includes(w))||!!cifras&&String(p.numero).includes(cifras)||!!c&&!/[a-z]/.test(n)&&sinPrefijo(p.datos.tel).includes(c)
}
function plazo(p){
 const dias=Math.round((Date.parse(p.datos.fecha)-Date.parse(hoy()))/864e5)
 return dias<0?'Atrasado':dias===0?'Hoy':dias===1?'Mañana':'En '+dias+' días'
}
const dineroDevuelto=(p,v)=>p.devolver?p.pagado?v?`Devuelve ${dinero(p.total)} al cliente desde tu banco.`:`El taller te devolverá ${dinero(p.total)}.`:v?`El cliente avisó una transferencia de ${dinero(p.total)}, comprobante ${esc(p.transferencia?.comprobante||'')}. Búscala en tu banco: si llegó, reactiva el pedido o devuelve el dinero.`:'El taller está revisando tu transferencia. Reactivará el pedido o te devolverá el dinero.':p.devuelto?'Dinero devuelto el '+fechaLarga(p.devuelto)+'.':''
const estadoDe=(p,v)=>p.estado==='Pendiente'?p.transferencia?'Por verificar':noLlego(p)&&!v?'Revisar pago':'Por pagar':p.motivo||p.estado
const pagoDe=p=>p.transferencia&&(p.estado==='Pendiente'||p.devolver&&!p.pagado)?'Por verificar':p.intentos.at(-1)?.resultado||(p.estado==='Cancelado'?'Sin pago':'Pendiente')
function pedido(p,v){
 const {datos:d,numero:n}=p,ultimo=p.intentos.at(-1),etapa=etapas.indexOf(p.estado),l=p.lineas[0],quedan=p.lineas.length-1,aviso=p.estado==='Cancelado'?dineroDevuelto(p,v):''
 const estado=estadoDe(p,v),t=config.taller,volver=v&&anteriorDe(p)
 const movil=telefono(d.tel)
 return `<section class="panel" data-numero="${n}" aria-label="Pedido ${n}"><div class="row"><h3>#${n}${v?' · '+esc(d.nombre):''}</h3><b class="estado" data-estado="${p.estado}">${estado}</b></div>
 ${p.estado==='Cancelado'?'':`<div class="etapas" aria-hidden="true">${etapas.map((_,i)=>`<i class="${i<=etapa?'hecha':''}"></i>`).join('')}</div>`}
 <div class="line"><div class="mini">${dibujo(l.id)}</div><div class="grow"><strong>${esc(nombreDe(l))}</strong><small>${plural(l.unidades,'unidad','unidades')}${quedan?' y '+plural(quedan,'pieza más','piezas más'):''}${l.texto?' · «'+esc(l.texto)+'»':''}</small><small>${d.modo==='Entrega'?'A domicilio':'Retiro'} · ${fechaLarga(d.fecha)}</small></div><b>${dinero(p.total)}</b></div>
 <details><summary>Detalle del pedido</summary>${lineas(p.lineas)}
 <dl class="ficha">${d.nota?`<div><dt>Observaciones</dt><dd>${esc(d.nota)}</dd></div>`:''}<div><dt>${d.modo==='Entrega'?'Dirección':'Retiro'}</dt><dd>${d.modo==='Entrega'?esc(d.direccion||'—'):lugarRetiro()}</dd></div>
 <div><dt>Envío</dt><dd>${p.porte?dinero(p.porte):'Gratis'}</dd></div>${d.tel?`<div><dt>Celular</dt><dd>${esc(d.tel)}</dd></div>`:''}<div><dt>Pago</dt><dd>${esc(pagoDe(p))}</dd></div><div><dt>Pedido el</dt><dd>${fechaLarga(p.creado,true)}</dd></div></dl>
 ${v&&/^[1-9]\d{9,14}$/.test(movil)?wa(movil,`Hola ${d.nombre.split(' ')[0]}, te escribo de Lolarte en Casa por tu pedido #${n}.`,'Escribir al cliente','olive wide'):!v&&t?wa(t.whatsapp,saludo(p),'Escribir al taller','olive wide'):''}
 ${!v&&remoto?btn('guardarEnlace:'+n,'Copiar enlace de seguimiento','texto wide'):''}
 ${volver?btn('atras:'+n,'Volver a «'+estadoDe({...p,estado:volver},true)+'»','texto wide',visto(p)):''}
 ${v&&remoto&&!activo(p)&&!p.devolver&&!p.olvidado?btn('olvidar:'+n,'Borrar datos del cliente','texto wide'):''}</details>
 ${noLlego(p)?`<p class="verificar">${v?'No encontraste':'El taller no encontró'} el comprobante <b>${esc(ultimo.comprobante||'')}</b>. ${v?'El cliente lo ve en su pedido y puede corregirlo.':'Revisa el número y corrígelo; no transfieras otra vez.'}</p>`:''}
 ${p.estado==='Pendiente'&&p.transferencia?`<p class="verificar">Comprobante <b>${esc(p.transferencia.comprobante)}</b>. ${v?'Comprueba el depósito en tu banco.':'El taller está verificando el depósito.'}</p>`:p.estado==='Pendiente'&&p.vence&&!simula()?`<p class="nota">Reservado hasta el ${fechaLarga(p.vence,true)}.</p>`:''}
 ${aviso?`<p class="verificar">${aviso}</p>`:''}
 ${activo(p)?`<div class="tools">${v&&siguiente[p.estado]?btn('next:'+n,({Recibido:'Empezar a preparar','En preparación':'Marcar listo',Listo:'Marcar entregado'})[p.estado],'primary',visto(p)):p.estado==='Pendiente'?v?btn('verificar:'+n,p.transferencia?'Verificar pago':'Registrar pago','primary'):btn('pago:'+n,p.transferencia?'Ver transferencia':noLlego(p)?'Corregir comprobante':'Pagar',p.transferencia?'olive':'primary'):''}${cancelable(p,v)?btn('cancel:'+n,'Cancelar','texto','aria-label="Cancelar pedido '+n+'"'):''}</div>`:v&&p.devolver?`<div class="tools apiladas">${btn('reactivar:'+n,'Reactivar pedido','primary',visto(p))}${p.pagado?'':btn('descartar:'+n,'No ha llegado','olive',visto(p))}${btn('devuelto:'+n,'Ya devolví el dinero','olive',visto(p))}</div>`:!v&&p.estado==='Cancelado'&&avisable(p)&&(!simula()||noLlego(p))?`<div class="tools">${btn('pago:'+n,p.transferencia||noLlego(p)?'Corregir comprobante':'Ya había transferido','olive')}</div>`:''}</section>`
}

// Taller
function falta(){
 const porRevisar=visibles().filter(p=>p.porRevisar).length
 return [[!s.cuenta,'cobros','Escribe tu cuenta de cobro'],[!config.taller,'ajustes','Completa tus datos de contacto y entrega'],[porRevisar>0,'inventario',`Revisa precio, medidas y foto de ${plural(porRevisar,'pieza','piezas')}`]].filter(x=>x[0])
}
function apertura(){
 if(config.demo||!remoto||!s.ventas)return ''
 const f=falta()
 return config.abierta?`<section class="apertura-taller"><p><b>La tienda está abierta.</b> Pausa los pedidos si te vas de viaje o necesitas ponerte al día.</p>${btn('abrirTienda:0','Pausar pedidos','olive')}</section>`:
 `<section class="apertura-taller"><p><b>La tienda no recibe pedidos.</b> ${f.length?'Antes de abrir:':'Todo listo. Ábrela cuando quieras.'}</p>${f.map(([,k,t])=>irA(k,ico('flecha')+'<span>'+t+'</span>','pendiente')).join('')}${btn('abrirTienda:1','Abrir la tienda','primary',f.length?'disabled':'')}</section>`
}
function panel(){
 if(remoto&&!vendedora)return sello('Panel de vendedora','solo para el taller')+`<form id="acceso"><label>Clave del taller<input name="pin" type="password" autocomplete="current-password" required maxlength="100" autocapitalize="none" spellcheck="false"></label><p role="alert"></p><button class="primary wide">${rueda('Entrar')}</button>${config.demo?'<p class="nota">La ventana donde se abrió el servidor indica dónde está la clave.</p>':''}</form>`
 const tab=(k,t)=>irA(k,t,'tab',page===k?'aria-current="page"':'')
 const cabeza=sello({cobros:'Datos de cobro',ajustes:'Datos del taller',inventario:'Piezas'}[page]||'Panel de vendedora',config.demo?'taller de demostración':'pedidos, piezas y cobros')+
  `<div class="tabs fijas">${tab('panel','Pedidos')}${tab('inventario','Piezas')}${tab('cobros','Cobros')}${remoto?tab('ajustes','Ajustes')+btn('salir','Salir','tab'):''}</div>`
 return cabeza+({inventario:existencias,cobros,ajustes}[page]||listaPedidos)()
}
function listaPedidos(){
 if(remoto&&!s.ventas)return '<p>Abriendo el taller…</p>'
 const todos=ventas(),pendientes=todos.filter(p=>activo(p)).sort((a,b)=>a.datos.fecha.localeCompare(b.datos.fecha)),limite=hoy(7),proximos=pendientes.filter(p=>p.datos.fecha<=limite&&p.estado!=='Pendiente').slice(0,5)
 const lista=todos.filter(p=>filtros[filtro](p)&&coincide(p,buscado))
 const verificarYa=todos.filter(filtros['Por verificar']).length,devoluciones=todos.filter(p=>p.devolver).length
 return `${apertura()}${verificarYa?btn('filtro:Por verificar',ico('repetir')+'<span>'+plural(verificarYa,'transferencia','transferencias')+' por verificar</span>'+ico('flecha'),'pendiente urgente'):''}${devoluciones?btn('filtro:Cancelados',ico('repetir')+'<span>'+plural(devoluciones,'pago','pagos')+' por devolver o reactivar</span>'+ico('flecha'),'pendiente urgente'):''}<section class="agenda"><h2>${ico('recordar')}Próximas entregas</h2>${proximos.map(p=>`<div class="reminder"><b>${plazo(p)}</b><span>${esc(p.datos.nombre)} · #${p.numero}<small>${esc(nombreDe(p.lineas[0]))} · ${p.estado==='Listo'?p.datos.modo==='Entrega'?'Listo para llevar':'Listo para retirar':p.estado==='Recibido'?'Por preparar':'En preparación'}</small></span></div>`).join('')||'<p>Nada que entregar en los próximos 7 días.</p>'}</section>
 ${btn('registro','Registrar pedido','olive wide')}
 <div class="cabeza">${titular('Lista de pedidos','h2')}${nota(plural(pendientes.length,'activo','activos'))}</div>
 <div class="tabs filtros" role="group" aria-label="Filtrar pedidos">${Object.keys(filtros).map(k=>btn('filtro:'+k,k+' '+todos.filter(filtros[k]).length,'tab',`aria-pressed="${k===filtro}"`)).join('')}</div>
 ${todos.length>8||buscado?`<form class="search" id="buscarPedido" role="search">${ico('buscar')}<input name="q" type="search" enterkeyhint="search" aria-label="Buscar pedido" placeholder="Nombre, número o celular" value="${esc(buscado)}" maxlength="60" autocomplete="off"><button class="round" aria-label="Buscar">${ico('flecha')}</button></form>`:''}
 ${lista.map(p=>pedido(p,true)).join('')||`<p>${buscado?'Ningún pedido coincide con «'+esc(buscado)+'» en esta lista.':'Sin pedidos en esta lista.'}</p>`}${s.hayMas?btn('historial','Ver pedidos anteriores','olive wide'):''}`
}
function existencias(){
 return `<p>Unidades físicas en el taller. Lo reservado por pedidos no se puede quitar.</p>${remoto?btn('editar:nueva',ico('mas')+'<span>Añadir una pieza</span>','olive wide'):''}
 ${piezas.map(p=>`<div class="line ${p.visible?'':'apagada'}"><div class="mini">${dibujo(p.id)}</div><div class="grow"><strong>${esc(p.nombre)}</strong><small>${dinero(p.precio)}${p.visible?'':' · Oculta'}</small><small>Reservadas ${reserva(s,p.id)} · Disponibles ${libre(s,p.id)}</small>${remoto?btn('editar:'+p.id,p.porRevisar&&!config.demo?'Revisar y editar':'Editar','texto','aria-label="Editar '+esc(p.nombre)+'"'):''}</div>
 <div class="step">${btn('dec:'+p.id,ico('menos'),'','aria-label="Quitar una unidad de '+esc(p.nombre)+'"')}${remoto?`<input class="unidades" inputmode="numeric" pattern="[0-9]{1,4}" maxlength="4" data-unidades="${p.id}" value="${s.stock[p.id]}" aria-label="Unidades de ${esc(p.nombre)}" autocomplete="off" enterkeyhint="done">`:`<span>${s.stock[p.id]}</span>`}${btn('inc:'+p.id,ico('mas'),'','aria-label="Sumar una unidad de '+esc(p.nombre)+'"')}</div></div>`).join('')}`
}
function cuerpoEditar(p){
 const campo=(k,t,max,v,extra='')=>`<label>${t}<input name="${k}" required maxlength="${max}" value="${esc(v)}" autocomplete="off" ${extra}></label>`
 const cs=[...new Set([...ORDEN,...piezas.map(p=>p.categoria)].map(rotulo))]
 return `<form id="pieza" data-id="${p?p.id:''}" data-antes="${p?esc(huellaPieza(p)):''}">
 <div class="cambioFoto"><div class="muestra">${p?dibujo(p.id,'ficha'):`<span class="sinfoto">${ico('camara')}</span>`}</div><label class="olive subir">${ico('camara')}<span>${p?'Cambiar foto':'Elegir foto'}</span><input type="file" name="archivo" accept="image/*" ${p?'':'required'}></label><small>Con luz natural y la pieza completa en el centro.</small></div>
 ${campo('nombre','Nombre',40,p?.nombre||'','minlength="3" autocapitalize="sentences"')}
 <div class="doble">${campo('precio','Precio en dólares',9,p?(p.precio/100).toFixed(2):'','inputmode="decimal" placeholder="20.50"')}${p?'':campo('unidades','Unidades en el taller',4,'1','inputmode="numeric" pattern="[0-9]{1,4}"')}</div>
 ${campo('medida','Medidas',40,p?.medida||'','minlength="2" placeholder="24 cm de alto"')}
 <label>Categoría<input name="categoria" list="categorias" required minlength="3" maxlength="24" value="${esc(rotulo(p?.categoria||''))}" autocomplete="off"></label><datalist id="categorias">${cs.map(c=>`<option value="${esc(c)}">`).join('')}</datalist>
 <label>Descripción<textarea name="descripcion" required minlength="10" maxlength="300" rows="4">${esc(p?.descripcion||'')}</textarea></label>
 <label class="marca"><input type="checkbox" name="visible" ${!p||p.visible?'checked':''}><span>A la venta<small>Si la quitas, deja de verse en la tienda.</small></span></label>
 <button class="primary wide">${rueda(p?'Guardar pieza':'Añadir pieza')}</button></form>`
}
function cobros(){
 const c=s.cuenta||{},campo=(k,t,max,extra='')=>`<label>${t}<input name="${k}" required maxlength="${max}" value="${esc(c[k]||'')}" autocomplete="off" ${extra}></label>`
 return `<p>${s.cuenta?'Tus clientes ven esta cuenta solo después de hacer un pedido.':config.demo?'Todavía se enseña una cuenta de ejemplo. Al guardar la tuya se apaga la simulación de pagos.':'Aquí llegará el dinero de tus ventas. Tus clientes verán la cuenta solo después de hacer un pedido.'}</p>
 <form id="cuenta">${campo('banco','Banco o cooperativa',40)}
 <label>Tipo de cuenta<select class="campo" name="tipo">${['Ahorros','Corriente'].map(t=>`<option ${c.tipo===t?'selected':''}>${t}</option>`).join('')}</select></label>
 ${campo('numero','Número de cuenta',24,'inputmode="numeric"')}${campo('titular','Titular',70)}${campo('cedula','Cédula o RUC',16,'inputmode="numeric"')}
 <p role="alert"></p><button class="primary wide">${rueda('Guardar cuenta')}</button></form>${s.cuenta&&config.demo?btn('quitarCuenta','Volver a la cuenta de ejemplo','texto wide'):''}`
}
function ajustes(){
 const t=config.taller,v=t||{...taller},campo=(k,r,max,valor,extra='',ayuda='')=>`<label>${r}${ayuda?`<small>${ayuda}</small>`:''}<input name="${k}" required maxlength="${max}" value="${esc(valor)}" autocomplete="off" ${extra}></label>`
 return `<p>Tus clientes ven estos datos al comprar y en el pie de la tienda.</p>
 <form id="taller">${campo('responsable','Nombre de la responsable o del negocio',80,v.responsable)}
 ${campo('whatsapp','WhatsApp',20,t?'+'+v.whatsapp:'','type="tel" inputmode="tel" placeholder="099 123 4567"')}
 ${campo('direccion','Dirección para retirar',140,v.direccion,'placeholder="Calle, número y referencia"')}
 ${campo('horario','Horario de retiro',100,v.horario,'placeholder="Lunes a viernes, 9:00 a 17:00"')}
 <div class="doble">${campo('envio','Costo de envío en dólares',7,(v.envio/100).toFixed(2),'inputmode="decimal"')}${campo('dias','Días de preparación',2,v.dias,'inputmode="numeric"')}</div>
 ${campo('zona','Zona de entregas',60,v.zona,'placeholder="Cuenca urbano"')}
 <p role="alert"></p><button class="primary wide">${rueda('Guardar datos')}</button></form>
 <section class="copia"><h2>Copia de seguridad</h2><p>Un archivo con pedidos, piezas y fotos. Guárdalo en un lugar privado: contiene datos de tus clientes.</p><a class="olive wide" href="/api/taller/respaldo" download>Descargar copia</a></section>`
}

// Información
function paginaAyuda(){
 const t=datosTaller(),pasos=[['Elige tu pieza','Puedes pedirla con un nombre o un color. Escríbelo en la ficha.'],['Haz el pedido','Dinos tu nombre, tu celular y si la retiras o la llevamos.'],['Transfiere','Usa los datos de la cuenta y el valor exacto. Después escribe el número de comprobante.'],['Espera tu pieza',`La preparamos en ${plural(t.dias,'día','días')} desde el pedido. Mira cómo va en «Mis pedidos».`]]
 return sello('Cómo comprar','paso a paso')+`<ol class="pasos">${pasos.map(([a,b])=>`<li><h2>${a}</h2><p>${b}</p></li>`).join('')}</ol>
 <div class="prosa"><h2>Reserva</h2><p>Al confirmar, tus piezas quedan reservadas ${HORAS_RESERVA} horas. Si no llega el aviso de tu transferencia, el pedido se cancela solo y las piezas vuelven a la tienda.</p>
 <h2>Entrega</h2><p>Retiro en el taller: gratis.${config.taller?' '+esc(t.direccion)+'. '+esc(t.horario)+'.':''}<br>A domicilio en ${esc(t.zona)}: ${t.envio?dinero(t.envio):'gratis'}.</p>
 <h2>Cambios y cancelación</h2><p>Puedes cancelar desde «Mis pedidos» hasta que avises tu transferencia. Después, escríbenos: si aún no empezamos tu pieza, la cancelamos y te devolvemos el dinero.</p>
 <h2>Ver tu pedido</h2><p>Tus pedidos se ven en el teléfono donde los hiciste. Para abrirlos en otro, copia el enlace de seguimiento desde el detalle del pedido.</p>
 ${config.taller?wa(t.whatsapp,'Hola, tengo una pregunta sobre Lolarte en Casa.','Escribir por WhatsApp','primary'):''}</div>`
}
function paginaPrivacidad(){
 const t=config.taller
 return sello('Privacidad','tus datos, claros')+`<div class="prosa"><p>${t?esc(t.responsable)+', de Lolarte en Casa,':'Lolarte en Casa'} es responsable de los datos que escribes en esta tienda.</p>
 <h2>Qué guardamos</h2><p>Tu nombre, celular, observaciones, dirección si pides entrega, las piezas que compras y el número de comprobante de tu transferencia. No pedimos claves ni datos de tarjeta.</p>
 <h2>Para qué</h2><p>Solo para preparar, cobrar y entregar tu pedido, y para llevar las cuentas del taller. No los vendemos, no los usamos para publicidad y no hay rastreadores en esta página.</p>
 <h2>En tu teléfono</h2><p>Tu carrito, tus favoritos y la llave de tus pedidos se guardan en tu navegador. Si borras los datos del navegador, desaparecen.</p>
 <h2>Tus derechos</h2><p>Puedes pedir ver, corregir o borrar tus datos cuando quieras. ${t?'Escríbenos por WhatsApp y dinos tu número de pedido.':'Escribe al taller y dinos tu número de pedido.'}</p>
 ${t?wa(t.whatsapp,'Hola, quiero hacer una consulta sobre mis datos en Lolarte en Casa.','Escribir por WhatsApp','primary'):''}</div>`
}
const enlaces=()=>'<div class="enlaces">'+Object.entries({pedidos:'Mis pedidos',favoritos:'Favoritos',ayuda:'Cómo comprar',privacidad:'Privacidad',...((config.demo||vendedora)&&{panel:'Panel de vendedora'})}).map(([k,t])=>irA(k,ico(k)+'<span>'+t+'</span>'+ico('flecha'),'enlace')).join('')+'</div>'
const cuerpoMenu=()=>`<div class="grande">${irA('inicio',rueda('Inicio'))}${irA('categorias',rueda('Categorías'))}${btn('cesta',rueda('Carrito'))}${irA('pedidos',rueda('Mis pedidos'))}${irA('favoritos',rueda('Favoritos'))}${irA('ayuda',rueda('Cómo comprar'))}</div>`

function contenido(){
 switch(page){
 case 'inicio':case 'favoritos':return catalogo()
 case 'categorias':return colecciones()
 case 'perfil':return sello('Mi perfil','tus pedidos y favoritos')+enlaces()
 case 'pedidos':return sello('Mis pedidos','seguimiento de tus piezas')+(s.pedidos.map(p=>pedido(p,false)).join('')||(porTraer==='falla'?'<p role="status">No pudimos cargar tus pedidos. No se han perdido: revisa tu conexión.</p>'+btn('reintentar','Reintentar','olive'):porTraer?'<p role="status">Buscando tus pedidos…</p>':vacio('Aún no tienes pedidos en este teléfono.','inicio','Elegir una pieza')))
 case 'ayuda':return paginaAyuda()
 case 'privacidad':return paginaPrivacidad()
 case 'perdida':return sello('Página no encontrada','esta dirección ya no existe')+vacio('Puede que la pieza ya no esté a la venta o que el enlace esté incompleto.','inicio','Ver la tienda')
 default:return panel()
 }
}
;
// Movimiento de Lolarte.
// Una regla: la foto de una pieza nunca se escala, gira ni cambia de encuadre. Se desplaza o se descubre.
// Una sola familia de curvas: entra frenando (power3/4.out) y cambia de sitio con inicio y final suaves (power3.inOut).
// Las hojas (ficha, carrito, menú) entran y salen con CSS para poder interrumpirse en cualquier momento.
const reducir=window.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:true}
const animar=()=>typeof window.gsap?.timeline==="function" && !reducir.matches
const secuencias=new Set()
function secuencia(alTerminar){
 const tl=gsap.timeline({defaults:{ease:'power3.out',clearProps:'transform,opacity,clipPath'},
   onComplete:()=>{secuencias.delete(tl);alTerminar?.()}})
 secuencias.add(tl)
 return tl
}
function completar(){for(const tl of [...secuencias])tl.progress(1)}
reducir.addEventListener?.('change',()=>{if(reducir.matches){completar();observar()}})

// Quién se desliza: la página entera o, en iPhone, el marco (ver «.marco» en estilo.css).
const marco=!!(typeof CSS!=='undefined'&&CSS.supports?.('-webkit-touch-callout','none'))
const altura=()=>marco?document.body.scrollTop:scrollY
const mover=y=>marco?document.body.scrollTo(0,y):scrollTo(0,y)
if(marco&&!document.documentElement.classList.contains('marco')){const y=scrollY;document.documentElement.classList.add('marco');mover(y)}

// Los renglones de un título suben desde su propia línea.
function alzar(tl,root,t=0){
 const filas=root?.querySelectorAll('.titular .l>span')
 if(filas?.length)tl.fromTo(filas,{yPercent:115},{yPercent:0,duration:.9,stagger:.08,ease:'power4.out'},t)
}
function subir(tl,els,t=0,y=18){
 els=[...els].filter(el=>el.getClientRects().length&&el.getBoundingClientRect().top<innerHeight)
 if(els.length)tl.fromTo(els,{y,opacity:0},{y:0,opacity:1,duration:.6,stagger:Math.min(.06,.24/els.length)},t)
}

// En computadora, la primera visita se abre con una cortina: el nombre a los lados de la foto y todo sube.
// Empieza cuando la foto y las letras ya están listas, así que corre de una sola vez.
function correrCortina(tapa,fin){
 const d=document.documentElement
 d.classList.add('sube')
 tapa.innerHTML='<span class="l"><span>Lolarte</span></span>'+img(piezas[heroes[0]].fotos[0],'','','portada',true)+'<span class="l"><span>en Casa</span></span>'
 const saltar=()=>tl.progress(1)
 const cerrar=()=>{clearTimeout(respaldo);document.removeEventListener('keydown',saltar);fin()}
 const tl=secuencia(cerrar),respaldo=setTimeout(saltar,5000)
 tapa.addEventListener('click',saltar)
 document.addEventListener('keydown',saltar)
 const textos=tapa.querySelectorAll('.l>span'),foto=tapa.querySelector('img')
 tl.fromTo(textos,{yPercent:115},{yPercent:0,duration:.9,stagger:.08,ease:'power4.out',clearProps:''},.05)
 .fromTo(foto,{clipPath:'inset(100% 0% 0% 0%)'},{clipPath:'inset(0% 0% 0% 0%)',duration:.9,ease:'power3.inOut',clearProps:''},.2)
 .to(textos,{yPercent:-115,duration:.5,stagger:.05,ease:'power3.in',clearProps:''},1.4)
 .to(foto,{clipPath:'inset(0% 0% 100% 0%)',duration:.6,ease:'power3.inOut',clearProps:''},1.4)
 .to(tapa,{yPercent:-100,duration:.95,ease:'power4.inOut',clearProps:''},1.65)
 .fromTo('.portada',{y:90},{y:0,duration:.95,ease:'power4.inOut'},1.65)
 .set(tapa,{pointerEvents:'none',clearProps:''},2.1)
 alzar(tl,document.querySelector('.copy'),2.1)
 subir(tl,document.querySelectorAll('.copy .nota,.base>*'),2.25,14)
}
// La tapa está puesta desde el primer instante (arranque.js) con el color de la portada. Se funde cuando la foto y las
// letras ya están listas: nunca se ve la página a medio armar.
function entrada(){
 const d=document.documentElement,tapa=document.querySelector('.apertura')
 if(!tapa||!d.classList.contains('abre')||d.classList.contains('llega'))return
 // El logo se presenta una vez por visita: quien recarga solo espera lo que tarde la página.
 let primera=animar()
 try{
  if(sessionStorage.getItem('lolarte-presentada'))primera=false
  sessionStorage.setItem('lolarte-presentada','1')
 }catch{}
 const espera=ms=>new Promise(listo=>setTimeout(listo,ms))
 const fotos=[...document.querySelectorAll('.hero .activa img')]
 const lista=Promise.race([Promise.all([document.fonts?.ready,...fotos.map(f=>f.decode?.().catch(()=>{}))]),espera(3000)])
 const fin=()=>{tapa.remove();d.classList.remove('abre','llega','cortina','sube')}
 if(primera&&d.classList.contains('cortina'))return void lista.then(()=>requestAnimationFrame(()=>{
  if(d.classList.contains('llega')||modal.open)fin()
  else correrCortina(tapa,fin)
 }))
 const visto=performance.getEntriesByName?.('first-contentful-paint')[0]?.startTime??performance.now()
 const pausa=primera?Math.max(0,visto+1000-performance.now()):0
 const toque=new Promise(listo=>tapa.addEventListener('click',listo,{once:true}))
 Promise.all([lista,Promise.race([espera(pausa),toque])]).then(()=>requestAnimationFrame(()=>{
  d.classList.add('llega')
  if(primera&&!modal.open){
   const tl=secuencia()
   alzar(tl,document.querySelector('.copy'),.12)
   subir(tl,document.querySelectorAll('.copy .nota,.base>*'),.3,14)
  }
  setTimeout(fin,animar()?650:0)
 }))
}

function navegar(){
 if(!animar())return
 const tl=secuencia()
 alzar(tl,main.querySelector('.sello,.copy'))
 subir(tl,main.querySelectorAll('.sello>.nota,.copy>.nota,.base>*'),.12,14)
 subir(tl,main.querySelectorAll(':scope>:not(.sello,.hero,.espera,.colecciones)'),.1)
 // Los paneles de color suben enteros: desvanecerlos sobre papel los lavaría.
 const paneles=main.querySelector('.colecciones')
 if(paneles)tl.fromTo(paneles,{y:70},{y:0,duration:.8,ease:'power4.out'},0)
}

// Lo que está más abajo espera oculto y entra una sola vez al llegar a la pantalla.
let observador
function observar(){
 observador?.disconnect()
 observador=null
 if(typeof IntersectionObserver!=='function')return
 for(const el of main.querySelectorAll('.espera'))el.classList.remove('espera')
 if(!animar())return
 const visto=observador=new IntersectionObserver(entradas=>{
  const nuevos=entradas.filter(e=>e.isIntersecting).map(e=>e.target)
  if(!nuevos.length||visto!==observador)return
  for(const el of nuevos){visto.unobserve(el);el.classList.remove('espera')}
  if(animar())secuencia().fromTo(nuevos,{y:18,opacity:0},{y:0,opacity:1,duration:.55,stagger:.05},0)
 },{rootMargin:'0px'})
 // En el taller nada se mueve al desplazarse: un botón que entra en movimiento se escapa del dedo.
 if(enTaller())return
 for(const el of main.querySelectorAll('article,main>.line,.panel,.relato>*')){
  if(el.getBoundingClientRect().top<innerHeight)continue
  el.classList.add('espera')
  visto.observe(el)
 }
}
function revelar(){
 if(!animar())return
 const tl=secuencia()
 alzar(tl,main.querySelector('.tienda .cabeza'))
 subir(tl,main.querySelectorAll('article:not(.espera),.tienda .vacio'),.08)
}

// La cabecera es transparente solo sobre la portada.
let cuadro=0
function desplazado(){
 const hero=main.querySelector('.hero')
 document.body?.classList?.toggle('sobre',!!hero&&altura()<36)
}
window.addEventListener?.('scroll',()=>{if(!cuadro)cuadro=requestAnimationFrame(()=>{cuadro=0;desplazado();recordarSitio()})},{passive:true,capture:marco})

// Al pasar de una hoja a otra, la hoja se desliza hasta su nueva altura. «antes» es su borde superior previo.
function presentar(antes,quieta){
 if(!animar())return
 const tl=secuencia(),salto=antes===null?0:antes-modal.offsetTop
 // Sin GSAP a propósito: anularía el «translate» con el que la hoja entra y sale.
 if(Math.abs(salto)>1)modal.animate([{transform:`translateY(${salto}px)`},{transform:'none'}],{duration:500,easing:'cubic-bezier(.22,1,.36,1)'})
 if(quieta)return
 alzar(tl,modal,antes===null?.18:.05)
 if(antes!==null)subir(tl,modal.querySelectorAll(':scope>:not(.top,.nombre,.pieFicha)'),0,0)
 subir(tl,modal.querySelectorAll('.grande>*'),.16,22)
}

// Las vistas de una pieza se pasan como páginas, una al lado de la otra.
let intercambio
function cambiarFoto(el,html,dir){
 intercambio?.progress(1)
 const anterior=el.firstElementChild
 el.insertAdjacentHTML('beforeend',html)
 if(!animar()){anterior.remove();return}
 anterior.classList.add('saliendo')
 anterior.alt=''
 intercambio=secuencia(()=>anterior.remove())
 intercambio.to(anterior,{xPercent:-100*dir,duration:.55,ease:'power3.inOut'},0)
 .fromTo(el.lastElementChild,{xPercent:100*dir},{xPercent:0,duration:.55,ease:'power3.inOut'},0)
}

function acentuar(el){
 if(!animar()||!el)return
 // «transparent» es negro transparente: al mezclarlo, el destello pasaría por gris.
 const fondo=getComputedStyle(el).backgroundColor
 secuencia().fromTo(el,{backgroundColor:'rgba(238,205,152,.75)'},{backgroundColor:/, 0\)$|^transparent$/.test(fondo)?'rgba(238,205,152,0)':fondo,
  duration:.9,ease:'power1.out',clearProps:'backgroundColor'},0)
}
document.addEventListener('toggle',e=>{
 if(e.target.tagName==='DETAILS'&&e.target.open&&animar())subir(secuencia(),e.target.querySelectorAll(':scope>:not(summary)'),0,8)
},true)

// Los iconos solo responden al toque, con un gesto corto y sin rebotes.
const gestos=new WeakMap()
function animarIcono(icon){
 if(!animar()||!icon)return
 gestos.get(icon)?.progress(1)
 const partes=[...icon.children],k=icon.dataset.icon
 const ida=(el,a)=>{
  const tl=secuencia()
  gestos.set(icon,tl)
  tl.to(el,{...a,transformOrigin:'50% 50%',duration:.16,ease:'power2.out',clearProps:''}).to(el,{x:0,y:0,scale:1,duration:.32,ease:'power2.inOut'})
 }
 if(k==='favoritos')ida(icon,{scale:1.16})
 else if(k==='cesta')ida(partes[0],{y:-2})
 else if(k==='flecha')ida(partes,{x:3})
 else if(k==='menu')ida(partes[1],{x:-4})
 else if(k==='ordenar')ida(partes[0],{y:-2})
}

// Galería. Cada foto llega dentro de su ventana mientras la anterior se retira más despacio.
// El avance es lineal para que el dedo lo lleve; la curva la pone quien lo suelta.
function prepararCruce(area,dir){
 const n=vuelta,a=protagonista,capas=[]
 const tl=gsap.timeline({paused:true,defaults:{ease:'none',duration:1}})
 for(const [ventana,sale,entra] of [['.fotos',a,n(a+dir)],['.previa',n(a+1),n(a+1+dir)]]){
  const s=area.querySelector(`${ventana} [data-capa="${sale}"]`),e=area.querySelector(`${ventana} [data-capa="${entra}"]`)
  gsap.set(e,{visibility:'visible',zIndex:2})
  tl.fromTo(e,{xPercent:100*dir},{xPercent:0},0).fromTo(e.firstElementChild,{xPercent:-65*dir},{xPercent:0},0)
  .fromTo(s,{xPercent:0},{xPercent:-35*dir},0)
  capas.push(s,e,e.firstElementChild)
 }
 return {tl,dir,soltar(){tl.kill();gsap.set(capas,{clearProps:'all'})}}
}
function llevar(cruce,hasta,duration,ease,fin){
 const t=gsap.to(cruce.tl,{progress:hasta,duration,ease,onComplete:()=>{secuencias.delete(t);cruce.soltar();fin?.()}})
 secuencias.add(t)
}
// En iPhone la cabecera lleva el color de la portada y cambia a la par.
let cambiando
function cambiarTexto(area,poner,color){
 document.body.classList.add('cambia')
 clearTimeout(cambiando)
 cambiando=setTimeout(()=>document.body.classList.remove('cambia'),850)
 const tl=secuencia(),filas=area.querySelectorAll('.copy .l>span'),cifras=area.querySelectorAll('.serie>*')
 tl.fromTo(area,{backgroundColor:color},{backgroundColor:getComputedStyle(area).backgroundColor,duration:.8,ease:'power1.inOut',clearProps:'backgroundColor'},0)
 .to(filas,{yPercent:-115,duration:.32,stagger:.04,ease:'power2.in',clearProps:''},0)
 .to(cifras,{opacity:0,duration:.25,clearProps:''},0)
 .call(()=>{
  poner()
  gsap.set(cifras,{clearProps:'opacity'})
  // Si se completó de golpe, el texto nuevo ya está en su sitio.
  if(tl.progress()===1)return
  const nueva=secuencia()
  alzar(nueva,area)
  nueva.fromTo(cifras,{opacity:0},{opacity:1,duration:.4},.1)
 },null,.38)
}
;
// La tienda en el teléfono: estado, navegación, compra y taller.
const $=q=>document.querySelector(q),main=$('main'),modal=$('dialog')
// Con servidor, la página llega pintada y trae su estado. Sin él, es la demostración de un solo archivo.
const web=(()=>{try{return JSON.parse($('#estado')?.textContent||'null')}catch{return null}})()
const key='lolarte-cuenca-v3'
let timer,mios=[]
const guardado=(k,otro)=>{try{return JSON.parse(localStorage.getItem(k))??otro}catch{persist=false;return otro}}
function cargar(){
 const g=guardado(key+(remoto?'-tienda':''),null),limpio=inicial()
 if(!g||typeof g!=='object')return limpio
 const carrito=(Array.isArray(g.carrito)?g.carrito:[]).filter(l=>piezas[l?.id]&&Number.isInteger(l.unidades)&&l.unidades>0&&typeof l.texto==='string').map(({id,texto,unidades})=>({id,texto,unidades}))
 const favoritos=(Array.isArray(g.favoritos)?g.favoritos:[]).filter(id=>piezas[id])
 if(remoto)return {...limpio,carrito,favoritos,...(typeof g.clave==='string'&&{clave:g.clave,enviado:!!g.enviado})}
 return Array.isArray(g.stock)&&g.stock.length===piezas.length&&Array.isArray(g.pedidos)?{...limpio,...g,carrito,favoritos}:limpio
}
function guardar(){
 // Con servidor, en el teléfono solo quedan carrito y favoritos. Una venta que se está anotando no toca el carrito propio.
 const carrito=registrando?otroCarrito:s.carrito
 try{localStorage.setItem(key+(remoto?'-tienda':''),JSON.stringify(remoto?{carrito,favoritos:s.favoritos,clave:s.clave,enviado:s.enviado}:{...s,carrito}))}catch{persist=false}
}
let otroCarrito=[]
function registrar(si){
 if(si===registrando)return
 ;[s.carrito,otroCarrito]=[otroCarrito,s.carrito]
 registrando=si
 cabecera()
}
// Otra pestaña de la misma tienda pudo cambiar el carrito: se parte siempre de lo último guardado.
function releer(){
 if(!remoto||registrando||!persist)return
 const {carrito,favoritos,clave,enviado}=cargar()
 Object.assign(s,{carrito,favoritos,clave,enviado})
}
const leerMios=()=>{const g=guardado(key+'-codigos',[]);return Array.isArray(g)?g.filter(x=>Number.isInteger(x?.numero)&&typeof x.codigo==='string'):[]}
function recordar(numero,codigo){
 const vistos=new Set()
 mios=[{numero,codigo},...leerMios(),...mios].filter(m=>!vistos.has(m.numero)&&vistos.add(m.numero))
 try{localStorage.setItem(key+'-codigos',JSON.stringify(mios))}catch{persist=false}
}
const nuevaClave=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('')
function change(fn){
 releer()
 const copia=JSON.parse(JSON.stringify(s)),r=fn(copia)
 s=copia
 guardar()
 cabecera()
 return r
}
// Lo que se ve y lo que se lee van por separado: un lector de pantalla solo oye las regiones que ya estaban en la página.
function decir(t){
 const el=(modal.open?modal:document).querySelector('.voz')
 if(!el)return
 el.textContent=''
 setTimeout(()=>{el.textContent=t},80)
}
function aviso(t){
 const el=$('#aviso')
 callar()
 el.textContent=t
 // La capa superior queda por encima de cualquier hoja. Los navegadores antiguos lo muestran dentro de ella.
 if(el.showPopover)el.showPopover()
 else(modal.open?modal:document.body)?.append?.(el)
 timer=setTimeout(callar,Math.max(4000,t.length*90))
 decir(t)
}
function callar(){
 const el=$('#aviso')
 clearTimeout(timer)
 if(el.matches?.(':popover-open'))el.hidePopover()
 el.textContent=''
}

async function api(ruta,cuerpo){
 let r
 const foto=typeof Blob==='function'&&cuerpo instanceof Blob
 const opciones=cuerpo?{method:'POST',headers:{'Content-Type':foto?cuerpo.type:'application/json'},body:foto?cuerpo:JSON.stringify(cuerpo)}:{}
 const corte=typeof AbortController==='function'?new AbortController():null,limite=setTimeout(()=>corte?.abort(),foto?60000:15000)
 let j
 try{
  r=await fetch('/api/'+ruta,{...opciones,signal:corte?.signal})
  j=await r.json().catch(e=>{if(e.name==='AbortError')throw e;return {error:'El taller no respondió bien. Inténtalo de nuevo.'}})
 }catch{throw Error('Sin conexión con el taller. Revisa tu red e inténtalo de nuevo.')}
 finally{clearTimeout(limite)}
 if(!r.ok){
  if(r.status===401&&vendedora){vendedora=false;s.ventas=undefined;s.version=''}
  throw Object.assign(Error(j.error||'El taller no respondió bien. Inténtalo de nuevo.'),{estado:r.status})
 }
 return j
}
const codigo=n=>mios.find(m=>m.numero===n)?.codigo
const find=(c,n)=>c.pedidos.find(p=>p.numero===n)
function pedidoDe(n){
 const p=(enTaller()?ventas():s.pedidos).find(p=>p.numero===n)
 if(!p)throw Error('No encontramos ese pedido. Actualiza la página.')
 return p
}
function recibirCatalogo(c){
 config=c.config
 piezas.splice(0,piezas.length,...c.piezas)
 if('vendedora' in c)vendedora=c.vendedora
 $('footer').innerHTML=vistaPie()
}
async function sincronizar(){
 if(enTaller()&&vendedora)return sincronizarTaller()
 const [c,m]=await Promise.all([api('catalogo'),mios.length||s.enviado?api('mis-pedidos',{pedidos:mios,...(s.enviado&&{clave:s.clave})}):{pedidos:[],cuenta:null}])
 // Mientras llegaba la respuesta se pudo entrar al panel, que lleva sus propias cuentas.
 if(enTaller()&&vendedora)return sincronizarTaller()
 // Lo que sigue reemplaza los números del taller: al volver al panel hay que pedirlos completos.
 s.version='';porTraer=''
 recibirCatalogo(c)
 s.stock=c.disponibles
 s.reservas=piezas.map(()=>0)
 s.cuenta=m.cuenta
 s.pedidos=m.pedidos.sort((a,b)=>b.numero-a.numero)
 if(m.recuperado&&!compraAbierta()){
  // La red se cortó al confirmar, pero el pedido sí se guardó.
  recordar(m.recuperado.numero,m.recuperado.codigo)
  s.clave=undefined;s.enviado=false;s.carrito=[];borrador.guardar(null)
  cabecera();aviso('Tu pedido #'+m.recuperado.numero+' sí quedó registrado. Está en «Mis pedidos».')
 }
 guardar()
}
const compraAbierta=()=>modal.open&&modal.dataset.paso==='Hacer pedido'
let historial=0
async function sincronizarTaller(){
 const t=await api('taller?cerrados='+historial+(s.ventas&&s.version?'&v='+s.version:''))
 if(t.igual||!enTaller())return
 s.version=t.version;s.hayMas=t.hayMas
 recibirCatalogo(t)
 s.stock=t.fisico;s.reservas=t.reservas;s.ventas=t.pedidos;s.cuenta=t.cuenta
}
// Las órdenes del taller siempre terminan mirando qué quedó guardado, también si fallan.
const delTaller=async(ruta,cuerpo)=>{try{return await api(ruta,cuerpo)}finally{await sincronizarTaller().catch(()=>{})}}
const enviables=()=>s.carrito.map(({id,texto,unidades})=>({id,texto,unidades})),codigosTaller=new Map()
let claveRegistro=''
const seguimiento=(n,c)=>location.origin+'/pedidos#'+n+'-'+c
const servicio={
 async pedir(datos,total){
  if(registrando){
   const r=await api('pedidos',{clave:claveRegistro=claveRegistro||nuevaClave(),datos,total,taller:true,lineas:enviables()})
   claveRegistro='';s.carrito=[];codigosTaller.set(r.pedido.numero,r.codigo)
   await sincronizarTaller().catch(()=>{})
   return r.pedido.numero
  }
  // Una sola clave por compra: se guarda antes de enviar y reintentar nunca duplica el pedido.
  s.clave=s.clave||nuevaClave();s.enviado=true;guardar()
  const r=await api('pedidos',{clave:s.clave,datos,total,lineas:enviables()}).catch(e=>{if(e.estado&&e.estado<500){s.enviado=false;guardar()}throw e})
  s.enviado=false
  recordar(r.pedido.numero,r.codigo)
  s.clave=undefined;s.carrito=[];s.cuenta=r.cuenta;s.pedidos=[r.pedido,...s.pedidos.filter(p=>p.numero!==r.pedido.numero)];guardar()
  // El pedido ya existe: un corte de red aquí no debe parecer un fallo de la compra.
  await sincronizar().catch(()=>{})
  return r.pedido.numero
 },
 async pagar(n,aceptar){await api(`pedidos/${n}/pago`,{codigo:codigo(n),aceptar});await sincronizar()},
 async avisar(n,comprobante){await api(`pedidos/${n}/transferencia`,{codigo:codigo(n),comprobante});await sincronizar()},
 verificar:(n,llego,visto)=>delTaller(`taller/pedidos/${n}/pago`,{llego,...visto}),
 cuenta:d=>delTaller('taller/cuenta',d),
 async cancelar(n,visto){
  if(enTaller())return delTaller(`pedidos/${n}/cancelar`,{vendedora:true,...visto})
  try{await api(`pedidos/${n}/cancelar`,{codigo:codigo(n)})}finally{await sincronizar().catch(()=>{})}
 },
 avanzar:(n,visto)=>delTaller(`taller/pedidos/${n}/avanzar`,visto),
 ajustar:(id,cuerpo)=>delTaller('taller/inventario/'+id,cuerpo)
}

function cabecera(){
 $('nav').innerHTML=vistaNav()
 $('.actions').innerHTML=vistaAcciones()
 if(!persist&&!remoto&&$('#modo'))$('#modo').textContent='Solo en memoria · Los cambios se perderán al recargar'
}

// El botón «atrás» cierra la hoja abierta y luego vuelve a la página anterior.
// Con servidor, además, cada página y cada pieza tienen su propia dirección.
const hist=typeof history==='undefined'?null:history
let perdida=false
const lugar=mas=>({page,cat,query,...mas})
function anotar(mas,nuevo){
 const l=lugar(mas)
 try{hist?.[nuevo?'pushState':'replaceState'](l,'',remoto?perdida?location.href:direccionDe(l):undefined)}catch{}
 ponerTitulo(l)
}
// El navegador recuerda dónde iba cada página; dentro del marco hay que hacerlo a mano.
const sitios=new Map(),sitio=()=>[page,cat,query].join('|')
const recordarSitio=()=>{if(marco&&!modal.open)sitios.set(sitio(),altura())}
function ponerTitulo(l){if(remoto)document.title=tituloDe(l)}
let abridor=null
// El segundo toque de un doble toque caería sobre lo que acaba de aparecer bajo el dedo: confirmaría un pago sin leerlo.
let toque={x:0,y:0,t:0},pantalla=0
// Se cuenta desde que lo nuevo se ve: en un teléfono lento tarda más en pintarse.
const pantallaNueva=()=>{pantalla=performance.now();requestAnimationFrame(()=>setTimeout(()=>{pantalla=performance.now()}))}
document.addEventListener('click',e=>{
 if(!e.detail)return
 // La hora del dedo, no la de cuando el teléfono pudo atenderlo.
 const t=Math.min(e.timeStamp,performance.now())
 if(pantalla>toque.t&&t-pantalla<400&&Math.hypot(e.clientX-toque.x,e.clientY-toque.y)<48){e.stopPropagation();e.preventDefault();return}
 toque={x:e.clientX,y:e.clientY,t}
},true)
const sacarAviso=()=>{const el=$('#aviso');if(modal.contains?.(el))document.body.append(el)}
const mostrar=()=>{
 abridor=document.activeElement
 if(modal.showModal)modal.showModal();else{modal.setAttribute('open','');main.inert=true}
 document.body?.classList?.add('hoja')
}
function ocultar(){
 if(!modal.open)return
 pantallaNueva()
 registrar(false)
 sacarAviso()
 if(modal.close)modal.close();else{modal.removeAttribute('open');main.inert=false}
 document.body?.classList?.remove('hoja')
}
function cerrar(){
 completar()
 const estado=hist?.state
 ocultar()
 if(estado?.directa)anotar({},false)
 else if(estado?.hoja){ponerTitulo(lugar());hist.back()}
}
function abrir(t,cuerpo,{quieta=false,pieza}={}){
 completar()
 if(!quieta){callar();pantallaNueva()}
 const abierta=modal.open,antes=abierta?modal.offsetTop:null,desplazamiento=quieta?modal.scrollTop:0
 if(abierta)sacarAviso()
 modal.dataset.paso=t
 modal.innerHTML=hoja(t,cuerpo)
 if(t==='Lolarte en Casa'){
  const logo=$('.brand img')?.cloneNode()
  if(logo){logo.alt=t;modal.querySelector('#titulo').replaceChildren(logo)}
 }
 const previo=hist?.state||{}
 if(!abierta)mostrar()
 anotar({hoja:1,...(pieza!==undefined&&{pieza}),...(abierta&&previo.directa&&{directa:1})},!abierta&&!previo.hoja)
 modal.scrollTop=desplazamiento
 if(!quieta)modal.querySelector('#titulo')?.focus({preventScroll:true})
 presentar(antes,quieta)
}
const piezaAbierta=()=>modal.open&&modal.dataset.paso==='Detalle de producto'?hist?.state?.pieza??eleccion:undefined
let eleccion=0
function ficha(id){eleccion=id;abrir('Detalle de producto',cuerpoFicha(id),{pieza:id})}
function cesta(quieta=false,accion){
 abrir('Tu carrito',cuerpoCesta(),{quieta})
 if(!quieta)return
 // El foco se queda en el mismo botón después de repintar.
 const b=modal.querySelector(`[data-a="${accion}"]`)||modal.querySelector('[data-a^="mas:"]')||modal.querySelector('#titulo')
 b?.focus({preventScroll:true})
 if(animar())acentuar(b?.closest('.step'))
}
const borrador={leer(){try{return JSON.parse(sessionStorage.getItem('lolarte-borrador'))||{}}catch{return {}}},guardar(d){try{d?sessionStorage.setItem('lolarte-borrador',JSON.stringify(d)):sessionStorage.removeItem('lolarte-borrador')}catch{}}}
function checkout(){
 abrir('Hacer pedido',cuerpoPedido(borrador.leer()))
}
const pago=p=>abrir('Pagar por transferencia',cuerpoPago(p))

function render(){
 completar()
 atrasado=false
 cabecera()
 main.dataset.pagina=page
 main.innerHTML=contenido()
 observar()
 desplazado()
 programar()
}
function ir(k,atras=false){
 callar();pantallaNueva()
 const hojaAntes=hist?.state?.hoja
 ocultar()
 const cambia=k!==page||cat!=='Todos'||query||perdida
 perdida=false;page=k;cat='Todos';query=''
 if(!atras)anotar({},!hojaAntes&&cambia)
 render()
 main.focus({preventScroll:true})
 mover(0);navegar()
 if(remoto)refrescar()
}
// Trae cambios de otros teléfonos sin mover la pantalla si nada cambió.
let consulta=0,avisado=false
const huella=()=>JSON.stringify([s.stock,s.reservas,s.pedidos,s.ventas,s.cuenta,config,piezas,vendedora,porTraer])
async function refrescar(){
 const turno=++consulta,antes=huella(),habia=s.ventas?.[0]?.numero
 try{await sincronizar()}catch(e){
  if(turno!==consulta)return
  // Sin sesión, el panel no puede seguir enseñando una lista que ya no se actualiza.
  if(enTaller()&&!vendedora){if(modal.open)cerrar();render()}
  if(porTraer==='cargando'){porTraer='falla';if(page==='pedidos')render()}
  else if((enTaller()||page==='pedidos'&&!porTraer)&&!avisado){avisado=true;aviso(e.message)}
  return
 }
 avisado=false
 if(turno!==consulta||huella()===antes)return
 atrasado=true
 // La hoja de pago también muestra lo que decidió el taller, sin borrar lo que se está escribiendo.
 const n=modal.open&&modal.dataset.paso==='Pagar por transferencia'&&Number(modal.querySelector('#transferencia')?.dataset.numero),p=n&&find(s,n)
 if(p&&(!activo(p)||p.estado!=='Pendiente')){cerrar();resolverPedido(n,p.estado==='Cancelado'?'El pedido #'+n+' se canceló':'El taller recibió tu pago')}
 repintar()
 if(enTaller()&&habia&&s.ventas?.[0]?.numero>habia)aviso('Pedido nuevo #'+s.ventas[0].numero)
}
// Repinta sin mover la página ni cerrar lo que estaba abierto. Espera si hay una hoja o algo a medio escribir.
let atrasado=false
function repintar(){
 const actual=document.activeElement
 if(!atrasado||pulsando||modal.open||porEnviar.size||['cobros','ajustes'].includes(page)&&vendedora||main.contains(actual)&&actual.matches('input,select,textarea'))return
 atrasado=false
 const a=actual?.dataset?.a,y=altura(),abiertos=[...main.querySelectorAll('.panel details[open]')].map(d=>d.closest('.panel').dataset.numero)
 const resumen=actual?.closest?.('summary')&&actual.closest('.panel')?.dataset.numero
 // Un pedido nuevo entra por arriba: la tarjeta que se está mirando no se mueve de su sitio.
 const borde=el=>el?el.getBoundingClientRect().top:0,ancla=altura()>8&&[...main.querySelectorAll('.panel')].find(el=>el.getBoundingClientRect().bottom>120),alto=borde(ancla)
 render()
 for(const n of abiertos)main.querySelector(`.panel[data-numero="${n}"] details`)?.setAttribute('open','')
 mover(y)
 const misma=ancla&&main.querySelector(`.panel[data-numero="${ancla.dataset.numero}"]`)
 if(misma)mover(altura()+borde(misma)-alto)
 const vuelve=a?`[data-a="${CSS.escape(a)}"]`:resumen?`.panel[data-numero="${resumen}"] summary`:''
 if(vuelve)main.querySelector(vuelve)?.focus({preventScroll:true})
}
// Nunca entre el toque y el clic: el botón desaparecería bajo el dedo.
let pulsando=false
document.addEventListener('pointerdown',()=>{pulsando=true},true)
for(const t of ['pointerup','pointercancel'])document.addEventListener(t,()=>setTimeout(()=>{pulsando=false;repintar()},350),true)
main.addEventListener('focusout',()=>setTimeout(repintar,350))
function error(e){
 const hueco=modal.open?modal.querySelector(':scope>[role=alert]'):main.querySelector('[role=alert]')
 if(!hueco)return aviso(e.message)
 hueco.textContent=e.message
 hueco.scrollIntoView?.({block:'nearest'})
}
async function ocupado(b,fn){
 if(b?.getAttribute?.('aria-busy')==='true')return
 b?.setAttribute?.('aria-busy','true')
 try{return await fn()}finally{b?.removeAttribute?.('aria-busy')}
}
const verLista=()=>main.querySelector('.filtros')?.scrollIntoView({block:'start'})
const verFiltro=()=>{const t=$('.filtros [aria-pressed=true]');if(t?.parentElement.scrollTo)t.parentElement.scrollTo({left:t.offsetLeft-40})}
// La colección elegida queda a la vista en la fila de pestañas, sin mover la página.
function verPestana(){const t=main.querySelector('.tabs [aria-pressed=true],.tabs [aria-current]'),fila=t?.parentElement;if(fila?.scrollTo)fila.scrollTo({left:t.offsetLeft-(fila.clientWidth-t.offsetWidth)/2})}
const irATienda=()=>$('#tienda')?.scrollIntoView({block:'start'})
function filtrar(c,q){
 pantallaNueva()
 const nuevo=page!=='inicio'||cat==='Todos'&&!query
 perdida=false;page='inicio';cat=c;query=q
 anotar({},nuevo&&!hist?.state?.hoja)
 render()
}

document.addEventListener('change',e=>{
 const el=e.target
 if(el.id==='orden'){sort=el.value;render();$('#orden')?.focus({preventScroll:true});revelar()}
 if(el.name==='modo'){
  const d=borrador.leer()
  $('#dom').innerHTML=el.value==='Entrega'?campoDireccion(d.direccion):lugarRetiro()
  $('#porte').textContent=textoPorte(el.value)
  acentuar($('#dom'))
  $('#total').textContent=dinero(subtotal(s.carrito)+envio(el.value,datosTaller()))
 }
 if(el.dataset.unidades){
  const id=Number(el.dataset.unidades),n=Number(el.value)
  if(/^\d{1,4}$/.test(el.value)&&n>=reserva(s,id))anotarUnidades(id,n,0)
  else{el.value=porEnviar.get(id)?.va??s.stock[id];aviso(`Escribe un número desde ${reserva(s,id)}, lo que ya está reservado.`)}
 }
 if(el.name==='archivo')(fotoEnCurso=elegirFoto(el)).catch(error)
})
// Lo escrito sobrevive a una recarga o a cerrar la hoja sin querer. Se borra al confirmar o al cerrar el navegador.
document.addEventListener('input',e=>{const f=e.target.form;if(f?.id==='pedido')borrador.guardar({...borrador.leer(),...Object.fromEntries(new FormData(f))})})

// La foto se reduce en el teléfono: sube rápido, sin la ubicación ni otros datos ocultos de la cámara.
let fotoLista=null,fotoEnCurso=null,fotosElegidas=0
async function reducirFoto(archivo){
 if(archivo.size>40e6)throw Error('Esa foto es demasiado grande.')
 const dir=URL.createObjectURL(archivo),el=new Image()
 try{
  el.src=dir
  try{await el.decode()}catch{throw Error('No pudimos abrir esa foto. Prueba con otra.')}
  if(Math.min(el.naturalWidth,el.naturalHeight)<400)throw Error('La foto es muy pequeña. Usa una de la cámara del teléfono.')
  if(Math.max(el.naturalWidth,el.naturalHeight)>4*Math.min(el.naturalWidth,el.naturalHeight))throw Error('Esa foto es muy alargada. Recórtala alrededor de la pieza.')
  const pintar=lado=>new Promise((ok,no)=>{
   const e=Math.min(1,lado/Math.max(el.naturalWidth,el.naturalHeight)),c=document.createElement('canvas')
   c.width=Math.round(el.naturalWidth*e);c.height=Math.round(el.naturalHeight*e)
   const x=c.getContext('2d');x.fillStyle='#faf8f2';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(el,0,0,c.width,c.height)
   c.toBlob(b=>b?ok({b,w:c.width,h:c.height}):no(Error('No pudimos preparar esa foto.')),'image/jpeg',.84)
  })
  const grande=await pintar(1600),mini=await pintar(Math.round(480*Math.max(1,el.naturalHeight/el.naturalWidth)))
  return {grande,mini}
 }finally{URL.revokeObjectURL(dir)}
}
async function elegirFoto(campo){
 const archivo=campo.files[0]
 if(!archivo)return
 // Si la nueva no sirve, se conserva la que se está viendo. Si se eligen dos seguidas, vale la última.
 const turno=++fotosElegidas,lista=await reducirFoto(archivo),muestra=modal.querySelector('.muestra')
 if(turno!==fotosElegidas)return
 fotoLista=lista
 if(!muestra)return
 const vieja=muestra.querySelector('img')?.src
 if(vieja?.startsWith('blob:'))URL.revokeObjectURL(vieja)
 muestra.innerHTML='<img alt="Foto elegida">'
 muestra.firstElementChild.src=URL.createObjectURL(lista.grande.b)
 modal.querySelector('.subir span').textContent='Cambiar foto'
 modal.querySelector(':scope>[role=alert]').textContent=''
}
async function guardarPieza(f){
 const {archivo,...d}=Object.fromEntries(new FormData(f)),id=f.dataset.id
 await fotoEnCurso?.catch(()=>{})
 const cuerpo={...d,visible:f.visible.checked,...(id&&{antes:f.dataset.antes}),...('unidades' in d&&{unidades:Number(d.unidades)})}
 if(fotoLista){
  const g=await api('taller/fotos',fotoLista.grande.b),m=await api('taller/fotos',fotoLista.mini.b)
  cuerpo.foto={id:g.id,mini:m.id,w:fotoLista.grande.w,h:fotoLista.grande.h}
 }else if(!id)throw Error('Elige una foto de la pieza.')
 await delTaller('taller/piezas'+(id?'/'+id:''),cuerpo)
 fotoLista=null
 cerrar();render();aviso(id?'Pieza guardada':'Pieza añadida a la tienda')
 if(id)acentuar(main.querySelector(`[data-pieza-taller="${id}"]`))
}
document.addEventListener('submit',async e=>{
 e.preventDefault()
 const f=e.target,b=f.querySelector('.primary')
 try{
  if(f.id==='pedido')await ocupado(b,async()=>{
   const datos=Object.fromEntries(new FormData(f)),anotada=registrando
   const total=subtotal(s.carrito)+envio(datos.modo,datosTaller())
   let n
   try{n=remoto?await servicio.pedir(datos,total):change(c=>pedir(c,datos,Date.now(),anotada?0:undefined))}
   catch(err){
    // Si cambiaron precios o existencias, la hoja se repinta con lo que hay ahora y conserva lo escrito.
    if(remoto&&err.estado===409){
     borrador.guardar(datos);await sincronizar().catch(()=>{})
     if(compraAbierta())piezas.some(p=>cantidad(s.carrito,p.id)>(p.visible?libre(s,p.id):0))?cesta():checkout()
    }
    throw err
   }
   borrador.guardar(null)
   if(anotada){
    filtro='Todos';buscado='';ocultar();ir('panel')
    const p=pedidoDe(n),c=codigosTaller.get(n),movil=telefono(p.datos.tel)
    abrir('Pedido #'+n+' registrado',cuerpoVerificar(p)+(c&&/^[1-9]\d{9,14}$/.test(movil)?wa(movil,`Hola ${p.datos.nombre.split(' ')[0]}, aquí puedes ver tu pedido #${n} de Lolarte en Casa: ${seguimiento(n,c)}`,'Enviar el pedido por WhatsApp','olive wide'):''))
   }
   else{ir('pedidos');pago(find(s,n))}
  })
  else if(f.id==='transferencia')await ocupado(b,async()=>{
   const n=Number(f.dataset.numero),comprobante=f.comprobante.value
   if(remoto)await servicio.avisar(n,comprobante);else change(c=>avisar(find(c,n),comprobante))
   cerrar();if(page!=='pedidos')ir('pedidos');else render()
   acentuar($('[data-numero="'+n+'"]'));aviso('Gracias. El taller verificará tu pago.')
  })
  else if(f.id==='cuenta')await ocupado(b,async()=>{
   const d=revisarCuenta(Object.fromEntries(new FormData(f)))
   if(remoto)await servicio.cuenta(d);else change(c=>{c.cuenta=d})
   render();main.focus({preventScroll:true});aviso('Cuenta guardada')
  })
  else if(f.id==='taller')await ocupado(b,async()=>{
   const d=Object.fromEntries(new FormData(f))
   revisarTaller(d);await delTaller('taller/ajustes',d)
   render();main.focus({preventScroll:true});aviso('Datos guardados')
  })
  else if(f.id==='buscarPedido'){buscado=f.q.value.trim();if(buscado)filtro='Todos';render();main.querySelector('#buscarPedido input')?.focus({preventScroll:true});verLista();aviso(plural(main.querySelectorAll('.panel').length,'pedido encontrado','pedidos encontrados'))}
  else if(f.id==='pieza')await ocupado(b,()=>guardarPieza(f))
  else if(f.id==='acceso')await ocupado(b,async()=>{
   await api('sesion',{pin:f.pin.value});vendedora=true
   await sincronizarTaller();render();main.focus({preventScroll:true});navegar()
  })
  else{
   const q=$('#q').value.trim()
   filtrar('Todos',q);revelar()
   if(!q)irATienda();else{mover(0);main.focus({preventScroll:true});const n=main.querySelectorAll('article').length;aviso(n?plural(n,'pieza encontrada','piezas encontradas'):'Sin resultados')}
  }
 }catch(err){
  if(sinSesion(err))return
  // El pedido cambió en el taller mientras la hoja estaba abierta: se enseña cómo quedó.
  if(remoto&&f.id==='transferencia'&&err.estado===409&&!/comprobante/.test(err.message)){await sincronizar().catch(()=>{});cerrar();render();return aviso(err.message)}
  error(err)
 }
})
// «Siguiente» en el teclado pasa de campo. Solo el botón confirma la compra.
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.isComposing||!e.target.matches?.('#pedido input'))return
 e.preventDefault()
 const cs=[...e.target.form.querySelectorAll('input:not([type=radio]),.primary')]
 cs[cs.indexOf(e.target)+1]?.focus()
})
// En la wifi del taller (HTTP) o dentro de un marco, el portapapeles moderno falta o se niega: se usa el método clásico.
async function copiar(t){
 try{return await navigator.clipboard.writeText(t)}catch{}
 const el=document.createElement('textarea')
 el.value=t;el.readOnly=true;el.className='oculto'
 const foco=document.activeElement
 ;(modal.open?modal:document.body).append(el);el.focus({preventScroll:true});el.setSelectionRange(0,t.length)
 const ok=document.execCommand('copy')
 el.remove();foco?.focus({preventScroll:true})
 if(!ok)throw Error('No se pudo copiar. Mantén pulsado el dato para copiarlo.')
}
async function compartir(titulo,texto,url){
 // Algunos navegadores ofrecen compartir pero lo rechazan: entonces se copia.
 const hecho=navigator.share&&await navigator.share({title:titulo,text:texto,url}).then(()=>true,e=>e.name==='AbortError')
 if(!hecho){await copiar(url?texto+' '+url:texto);aviso('Copiado para compartir')}
}
function sinSesion(err){
 if(err.estado!==401||!enTaller()||vendedora)return false
 if(main.querySelector('#acceso'))return false
 if(modal.open)cerrar()
 render();aviso('Tu sesión terminó. Escribe la clave para seguir.')
 return true
}
const loVisto=b=>({desde:b.dataset.desde,comprobante:b.dataset.comprobante})
let ultimoCambio=0
// Después de un cambio en un pedido, la hoja se cierra y la lista señala dónde ocurrió.
function resolverPedido(n,texto){
 ultimoCambio=performance.now();pantallaNueva()
 if(modal.open)cerrar()
 render()
 const el=main.querySelector('[data-numero="'+n+'"]')
 if(el){el.tabIndex=-1;el.focus({preventScroll:true});acentuar(el)}
 else{
  // El pedido pasó a otra lista: la vendedora sigue donde estaba, con los demás delante.
  const p=ventas().find(p=>p.numero===n),otra=p&&Object.keys(filtros).slice(1).find(k=>filtros[k](p))
  main.focus({preventScroll:true})
  if(otra)texto+='. Está en «'+otra+'»'
 }
 aviso(texto)
}
// Los toques seguidos se juntan en un envío, y el siguiente espera al anterior: con red lenta no se pierde ninguno.
const porEnviar=new Map()
function sumarUnidades(id,n){
 const campo=main.querySelector(`[data-unidades="${id}"]`),previo=porEnviar.get(id),va=(previo?.va??s.stock[id])+n
 if(va<reserva(s,id)||va>9999)throw Error('No puedes bajar de las unidades reservadas.')
 campo.value=va
 anotarUnidades(id,va,500)
}
function anotarUnidades(id,va,espera){
 // «base» es el número que se tenía delante al empezar: si otra persona lo cambió, el servidor lo dice.
 const x=porEnviar.get(id)||{base:s.stock[id]}
 clearTimeout(x.reloj);x.va=va;porEnviar.set(id,x)
 if(!x.viaja)x.reloj=setTimeout(()=>fijarUnidades(id),espera)
}
async function fijarUnidades(id){
 const x=porEnviar.get(id)
 if(!x||x.viaja)return
 clearTimeout(x.reloj)
 const fisico=x.va
 if(fisico===x.base){porEnviar.delete(id);return}
 x.viaja=true
 try{await servicio.ajustar(id,{fisico,antes:x.base})}
 catch(err){porEnviar.delete(id);if(!sinSesion(err)){if(page==='inventario')render();aviso(err.message)}return}
 if(s.stock[id]===x.base)s.stock[id]=fisico
 x.viaja=false;x.base=fisico
 if(x.va!==fisico)return fijarUnidades(id)
 porEnviar.delete(id)
 if(porEnviar.size||page!=='inventario')return
 const foco=document.activeElement?.dataset?.a||(document.activeElement?.dataset?.unidades&&'inc:'+id),y=altura()
 render();mover(y)
 const control=foco&&main.querySelector(`[data-a="${CSS.escape(foco)}"]`)
 control?.focus({preventScroll:true})
 acentuar(main.querySelector(`[data-unidades="${id}"]`)?.closest('.line'))
 decir(piezas[id].nombre+': '+plural(fisico,'unidad','unidades'))
}
async function resolver(b){
 const [a,i,v]=b.dataset.a.split(':'),id=Number(i)
 switch(a){
 case 'anterior':case 'siguiente':moverGaleria(a==='anterior'?-1:1,null,true);break
 case 'pausa':pausaFoco=false;pausa=!pausa;pintarPausa();programar();break
 case 'cerrar':cerrar();break
 case 'menu':abrir('Lolarte en Casa',cuerpoMenu());break
 case 'buscar':if(page!=='inicio')ir('inicio');completar();irATienda();$('#q')?.focus({preventScroll:true});break
 case 'registro':{
  // Si un corte dejó en duda la venta anterior, primero se averigua: reutilizar su clave la reemplazaría.
  let r
  if(claveRegistro){r=(await api('mis-pedidos',{clave:claveRegistro})).recuperado;claveRegistro='';if(r){otroCarrito=[];borrador.guardar(null)}}
  registrar(true);abrir('Registrar pedido','<p>Elige una pieza para personalizarla y añadirla al carrito.</p><div class="enlaces">'+visibles().map(p=>btn('pieza:'+p.id,'<span class="mini">'+dibujo(p.id)+'</span><span>'+esc(p.nombre)+'</span><b>'+dinero(p.precio)+'</b>','enlace')).join('')+'</div>')
  if(r)aviso('La venta anterior sí se guardó: es el pedido #'+r.numero);break
 }
 case 'reintentar':porTraer='cargando';render();main.focus({preventScroll:true});await refrescar();break
 case 'filtro':filtro=i;buscado='';render();$('.filtros [aria-pressed=true]')?.focus({preventScroll:true});verFiltro();if(b.classList.contains('pendiente'))verLista();break
 case 'perfil':case 'categorias':case 'inicio':case 'favoritos':case 'pedidos':case 'ayuda':case 'privacidad':case 'panel':case 'inventario':case 'cobros':case 'ajustes':ir(a);break
 case 'copiar':await copiar(b.dataset.copia);aviso('Copiado');break
 case 'guardarEnlace':await compartir('Pedido #'+id,'Mi pedido #'+id+' en Lolarte en Casa:',seguimiento(id,codigo(id)));break
 case 'verificar':abrir('Verificar pago',cuerpoVerificar(pedidoDe(id)));break
 case 'cobrado':case 'nollego':{
  const llego=a==='cobrado'
  if(!remoto)change(c=>verificar(find(c,id),llego))
  else await servicio.verificar(id,llego,loVisto(b))
  resolverPedido(id,llego?'Pago del #'+id+' registrado':'El cliente lo verá en su pedido');break
 }
 case 'devuelto':
  // El cliente lo lee en su pedido y no tiene vuelta atrás: un toque solo no basta.
  if(!modal.open){const p=pedidoDe(id);abrir('Devolver dinero',`<div class="nombre">${titular('¿Devolviste '+dinero(p.total)+'?','h3')}</div><p>${esc(p.datos.nombre)} leerá «Dinero devuelto» en su pedido. No se puede deshacer.</p>${btn('devuelto:'+id,'Sí, ya lo devolví','primary wide',visto(p))}${btn('cerrar','Todavía no','texto wide')}`);break}
  if(remoto)await delTaller(`taller/pedidos/${id}/devolucion`,loVisto(b));else change(c=>devolver(find(c,id)))
  resolverPedido(id,'Devolución del #'+id+' resuelta');break
 case 'descartar':
  if(remoto)await delTaller(`taller/pedidos/${id}/devolucion`,{...loVisto(b),llego:false});else change(c=>descartar(find(c,id)))
  resolverPedido(id,'El cliente lo verá en su pedido');break
 case 'olvidar':abrir('Borrar datos',`<div class="nombre">${titular('¿Borrar datos del #'+id+'?','h3')}</div><p>Se borran nombre, celular, dirección, observaciones y comprobante. El pedido y su valor se conservan para tus cuentas. Las copias de seguridad ya hechas no cambian. No se puede deshacer.</p>${btn('olvidarya:'+id,'Sí, borrar datos','primary wide')}${btn('cerrar','Conservar','texto wide')}`);break
 case 'olvidarya':await delTaller(`taller/pedidos/${id}/olvidar`,{});resolverPedido(id,'Datos borrados');break
 case 'editar':fotoLista=null;abrir(i==='nueva'?'Añadir pieza':'Editar pieza',cuerpoEditar(i==='nueva'?null:piezas[id]));break
 case 'abrirTienda':await delTaller('taller/abierta',{abierta:id===1});render();main.focus({preventScroll:true});aviso(id===1?'La tienda está abierta':'Pedidos en pausa');break
 case 'quitarCuenta':
  if(remoto)await servicio.cuenta({quitar:true});else change(c=>{delete c.cuenta})
  render();main.focus({preventScroll:true});aviso('Cuenta de ejemplo activa');break
 case 'salir':await api('salir',{});vendedora=false;s.ventas=undefined;ir('perfil');break
 case 'cat':case 'limpiar':{
  const enLista=!!b.closest?.('.tabs')
  filtrar(a==='cat'?i:'Todos','')
  if(a==='limpiar')irATienda();else mover(0)
  revelar()
  const t=$('.tab[aria-pressed=true]');verPestana();(enLista?t:main)?.focus({preventScroll:true});break
 }
 case 'fav':change(c=>{c.favoritos=c.favoritos.includes(id)?c.favoritos.filter(x=>x!==id):[...c.favoritos,id]})
  if(page==='favoritos'&&!modal.open){render();main.focus({preventScroll:true})}
  for(const el of document.querySelectorAll('[data-a="fav:'+id+'"]'))el.setAttribute('aria-pressed',s.favoritos.includes(id))
  break
 case 'compartir':await compartir('Lolarte en Casa',piezas[id].nombre+' · '+dinero(piezas[id].precio)+' · Lolarte en Casa',remoto?location.origin+direccionDe({pieza:id}):undefined);break
 case 'pieza':vista=0;personal='';ficha(id);break
 case 'casa':personal=$('#texto').value;abrir('Ver en un ambiente',cuerpoAmbiente(id),{pieza:id});break
 case 'volver':ficha(id);break
 case 'vista':{
  const anterior=vista
  vista=Number(v)
  if(vista===anterior)break
  const [k,z]=galeriaDe(piezas[id])[vista]
  cambiarFoto($('.principal'),img(k,z,piezas[id].nombre,'ficha',true),Math.sign(vista-anterior))
  modal.querySelectorAll('.thumbs button').forEach(el=>el.setAttribute('aria-pressed',el===b));break
 }
 case 'add':change(c=>agregar(c,id,$('#texto').value));personal='';cesta();aviso(piezas[id].nombre+', en tu carrito');break
 case 'cesta':cesta();break
 case 'menos':{const queda=s.carrito[id].unidades>1;change(c=>{if(!--c.carrito[id].unidades)c.carrito.splice(id,1)});cesta(true,queda?'menos:'+id:'');break}
 case 'mas':change(c=>agregar(c,c.carrito[id].id,c.carrito[id].texto));cesta(true,'mas:'+id);break
 case 'checkout':checkout();break
 case 'pago':pago(pedidoDe(id));break
 case 'ok':case 'no':
  if(remoto)await servicio.pagar(id,a==='ok')
  else change(c=>probar(find(c,id),a==='ok'))
  if(a==='no'){render();pago(pedidoDe(id))}else resolverPedido(id,'Pedido recibido · Sin cobro real')
  break
 case 'cancel':{
  const p=pedidoDe(id)
  abrir('Cancelar pedido',`<div class="nombre">${titular('¿Cancelar #'+id+'?','h3')}</div><p>Se liberarán las unidades reservadas. Esta acción no se puede deshacer.${enTaller()&&(p.pagado||p.transferencia)?' Después tendrás que devolver el dinero desde tu banco.':''}</p>${btn('confirm:'+id,'Sí, cancelar','primary wide',visto(p))}${btn('cerrar','Conservar pedido','texto wide')}`);break
 }
 case 'atras':
  if(remoto)await delTaller(`taller/pedidos/${id}/atras`,loVisto(b));else change(c=>deshacer(c,find(c,id)))
  resolverPedido(id,'Pedido #'+id+' · '+estadoDe(pedidoDe(id),true));break
 case 'reactivar':
  if(remoto)await delTaller(`taller/pedidos/${id}/reactivar`,loVisto(b));else change(c=>reactivar(c,find(c,id)))
  resolverPedido(id,'Pedido #'+id+' reactivado');break
 case 'historial':historial=Math.max(200,historial)+300;s.version='';await sincronizarTaller();render();break
 case 'confirm':case 'next':{
  // Entregar descuenta existencias: se confirma para que un toque doble no lo haga solo.
  if(a==='next'&&b.dataset.desde==='Listo'&&!modal.open){
   const p=pedidoDe(id)
   abrir('Entregar pedido',`<div class="nombre">${titular('¿Entregaste #'+id+'?','h3')}</div><p>${esc(p.datos.nombre)} · ${plural(p.lineas.reduce((n,l)=>n+l.unidades,0),'pieza','piezas')}. Se descontarán de tus existencias.</p>${btn('next:'+id,'Sí, entregado','primary wide',visto(p))}${btn('cerrar','Todavía no','texto wide')}`);break
  }
  if(!remoto)change(c=>avanzar(c,find(c,id),a==='confirm'))
  else await(a==='confirm'?servicio.cancelar(id,loVisto(b)):servicio.avanzar(id,loVisto(b)))
  resolverPedido(id,'Pedido #'+id+' · '+pedidoDe(id).estado);break
 }
 case 'inc':case 'dec':{
  const n=a==='inc'?1:-1
  if(remoto){sumarUnidades(id,n);return}
  change(c=>ajustar(c,id,c.stock[id]+n))
  render()
  const control=document.querySelector('[data-a="'+a+':'+id+'"]')
  control?.focus({preventScroll:true});acentuar(control?.closest('.line'))
 }
 }
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]')
 if(!b)return
 // Abrir en otra pestaña sigue funcionando como en cualquier enlace.
 if(b.tagName==='A'){if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault()}
 if(b.closest('.escena')&&performance.now()<ignorarToque)return
 const accion=b.dataset.a,espera=remoto&&/^(ok|no|confirm|next|atras|reactivar|descartar|historial|registro|reintentar|salir|cobrado|nollego|quitarCuenta|devuelto|olvidarya|abrirTienda)\b/.test(accion)
 // La lista se acaba de repintar: el segundo toque de un doble toque caería sobre otro botón.
 if(/^(next|cancel|verificar|devuelto|descartar|reactivar)\b/.test(accion)&&performance.now()-ultimoCambio<700)return
 try{if(espera)await ocupado(b,()=>resolver(b));else await resolver(b)}
 catch(err){
  // Si el servidor rechazó el cambio, la lista ya trae lo que hay de verdad.
  if(sinSesion(err))return
  if(remoto&&!enTaller()&&accion.startsWith('confirm')){await sincronizar().catch(()=>{});cerrar();render();return aviso(err.message)}
  if(remoto&&enTaller()&&err.estado===409&&(!modal.open||/^(cobrado|nollego|confirm|next|devuelto)/.test(accion))){if(modal.open)cerrar();render();aviso(err.message)}
  else{if(espera&&enTaller()&&!modal.open)render();error(err)}
 }
 const destino=b.isConnected?b:(modal.open?modal:document).querySelector(`[data-a="${CSS.escape(accion)}"]`)
 animarIcono(destino?.querySelector('.icon'))
 if(accion.startsWith('add'))animarIcono(document.querySelector('nav [data-icon=cesta]'))
})

const templar=()=>$('.hero.frio')?.classList.remove('frio')
let ciclo,ignorarToque=0,origenGesto=null,pausaFoco=false
function programar(){
 clearTimeout(ciclo)
 if(document.readyState==='complete'||!web)templar()
 const hero=$('.hero'),boton=$('.pausa')
 if(!hero||!boton)return
 const permitido=animar()
 boton.hidden=!permitido
 if(!permitido||pausa||document.hidden||modal.open)return
 ciclo=setTimeout(()=>{
  if(!hero.isConnected||document.hidden||modal.open)return
  if(hero.getBoundingClientRect().bottom>200&&!pausaFoco&&!origenGesto&&!document.querySelector('.apertura'))moverGaleria(1)
  else programar()
 },5500)
}
function pintarPausa(){
 const b=$('.pausa')
 b.innerHTML=ico(pausa?'play':'pausa')
 b.setAttribute('aria-label',(pausa?'Reproducir':'Pausar')+' galería')
}
function moverGaleria(dir,cruce,pedida=false){
 const area=$('.hero')
 if(!area||heroes.length<2)return
 templar()
 if(!cruce)completar()
 const mueve=animar()&&(cruce||prepararCruce(area,dir)),color=getComputedStyle(area).backgroundColor
 protagonista=vuelta(protagonista+dir)
 const actual=protagonista,p=piezas[heroes[actual]]
 area.dataset.tono=tonos[actual%4]
 const texto=()=>{
  $('.contador').textContent=tres(p.id+1)
  $('.serie .precio').textContent=dinero(p.precio)
  $('.copy .nota').textContent='('+p.medida+')'
  $('.copy h1').outerHTML=titular(p.nombre)
  for(const b of area.querySelectorAll('[data-a^="pieza:"]')){b.dataset.a='pieza:'+p.id;if(b.tagName==='A')b.href=direccionDe({pieza:p.id})}
  $('.base .link').setAttribute('aria-label','Ver pieza, '+p.nombre)
 }
 const fotos=()=>{for(const el of area.querySelectorAll('.capa'))el.classList.toggle('activa',Number(el.dataset.capa)===(el.closest('.previa')?vuelta(actual+1):actual))}
 if(mueve){
  llevar(mueve,1,cruce?.55:1,cruce?'power3.out':'power3.inOut',fotos)
  cambiarTexto(area,texto,color)
 }else{texto();fotos()}
 // Quien toma el control ya no ve la galería moverse sola.
 if((pedida||cruce)&&!pausa){pausa=true;pintarPausa()}
 // Quien pide el cambio lo oye; el avance automático no interrumpe.
 if(pedida)decir(p.nombre+', '+dinero(p.precio))
 programar()
}
main.addEventListener('focusin',e=>{pausaFoco=!!e.target.closest('.hero')&&e.target.matches(':focus-visible')})
main.addEventListener('focusout',()=>{pausaFoco=false})
// La foto sigue al dedo. Al soltar avanza o vuelve según la distancia y la velocidad.
let arrastre=null,velocidad=null
main.addEventListener('pointerdown',e=>{
 pausaFoco=false
 if(origenGesto&&!e.isPrimary)return soltarGesto(e,true)
 if(heroes.length>1&&e.target.closest('.escena')&&e.isPrimary&&e.button===0){origenGesto={x:e.clientX,y:e.clientY,id:e.pointerId};velocidad={x:e.clientX,t:e.timeStamp,v:0}}
})
main.addEventListener('dragstart',e=>{if(e.target.closest('.escena'))e.preventDefault()})
document.addEventListener('pointermove',e=>{
 if(!origenGesto||e.pointerId!==origenGesto.id||!animar())return
 const area=$('.hero')
 if(!area){origenGesto=arrastre=null;return}
 const dx=e.clientX-origenGesto.x,dy=e.clientY-origenGesto.y
 if(!arrastre&&(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy)*1.2))return
 if(e.timeStamp>velocidad.t)velocidad={x:e.clientX,t:e.timeStamp,v:(e.clientX-velocidad.x)/(e.timeStamp-velocidad.t)*.6+velocidad.v*.4}
 const dir=dx<0?1:-1
 if(arrastre?.dir!==dir){
  templar()
  if(arrastre)arrastre.soltar();else{completar();origenGesto.ancho=area.querySelector('.fotos').clientWidth}
  arrastre=prepararCruce(area,dir)
 }
 arrastre.tl.progress(Math.min(1,Math.abs(dx)/origenGesto.ancho))
})
function soltarGesto(e,cancelado){
 if(!origenGesto||!cancelado&&e.pointerId!==origenGesto.id)return
 const dx=e.clientX-origenGesto.x,dy=e.clientY-origenGesto.y,cruce=arrastre
 origenGesto=arrastre=null
 if(cruce){
  ignorarToque=performance.now()+400
  if(!cancelado&&(cruce.tl.progress()>.28||velocidad.v*-cruce.dir>.35))moverGaleria(cruce.dir,cruce)
  else{llevar(cruce,0,.4,'power3.out');programar()}
 }else if(!cancelado&&!animar()&&Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.3){
  ignorarToque=performance.now()+400
  moverGaleria(dx<0?1:-1)
 }
}
document.addEventListener('pointercancel',e=>soltarGesto(e,true))
document.addEventListener('pointerup',e=>soltarGesto(e,false))
// En la ficha, deslizar la foto pasa a la vista siguiente.
let inicioVista=null
modal.addEventListener('pointerdown',e=>{inicioVista=e.target.closest('.principal')?{x:e.clientX,y:e.clientY}:null})
modal.addEventListener('pointerup',e=>{
 if(!inicioVista)return
 const dx=e.clientX-inicioVista.x,dy=e.clientY-inicioVista.y
 inicioVista=null
 if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)*1.3)modal.querySelectorAll('.thumbs button')[vista+(dx<0?1:-1)]?.click()
})
// Al tocar, el texto del botón completa su giro aunque el dedo ya se haya levantado.
document.addEventListener('pointerdown',e=>{
 const r=e.target.closest?.('button,a')?.querySelector('.rueda')
 if(!r||!animar())return
 r.classList.add('gira');setTimeout(()=>r.classList.remove('gira'),420)
})
modal.addEventListener('close',()=>{
 if(modal.open)return
 programar()
 repintar()
 // Si quien abrió la hoja desapareció al repintar, el foco vuelve al contenido.
 if(!document.activeElement||document.activeElement===document.body)(abridor?.isConnected?abridor:main).focus?.({preventScroll:true})
})
modal.addEventListener('cancel',e=>{e.preventDefault();cerrar()})
modal.addEventListener('click',e=>{if(e.target===modal&&e.detail){const r=modal.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right||e.clientY>r.bottom)cerrar()}})
// Al salir de la app se envía lo que aún esperaba: el teléfono puede cerrarla sin avisar.
document.addEventListener('visibilitychange',()=>{if(document.hidden){completar();for(const id of [...porEnviar.keys()])fijarUnidades(id)}programar();if(remoto&&!document.hidden)refrescar()})
reducir.addEventListener?.('change',programar)
window.addEventListener?.('storage',e=>{if(remoto&&e.key?.startsWith(key)){releer();mios=leerMios();cabecera();if(page==='favoritos'||page==='pedidos'){atrasado=true;refrescar().then(repintar)}}})
window.addEventListener?.('load',()=>setTimeout(templar,600))
window.addEventListener?.('online',()=>{if(remoto)refrescar()})
window.addEventListener?.('popstate',e=>{
 const l=e.state||(remoto&&interpretar(location.pathname,location.search))||{}
 completar()
 const {page:p='inicio',cat:c='Todos',query:q='',pieza}=l
 if(modal.open&&(pieza===undefined||p!==page))ocultar()
 if(p!==page||c!==cat||q!==query){
  const guardada=sitios.get([p,c,q].join('|'))||0
  ir(p,true)
  if(c!=='Todos'||q){cat=c;query=q;render()}
  if(marco)mover(guardada)
 }
 if(l.hoja&&piezas[pieza]?.visible){vista=0;personal='';ficha(pieza)}
 else if(l.hoja)anotar({},false)
 else ponerTitulo(l)
})

function empezarEnWeb(){
 remoto=true
 medios=web.medios
 recibirCatalogo(web)
 const l=interpretar(location.pathname,location.search)
 perdida=web.perdida||!l
 ;({page,cat,query}=l||{page:'perdida',cat:'Todos',query:''})
 s=cargar()
 s.stock=web.disponibles;s.reservas=piezas.map(()=>0)
 mios=leerMios()
 // Enlace de seguimiento: la llave viaja después de «#», que el navegador nunca envía por la red.
 const llave=/^#(\d{4,9})-([a-f0-9]{48})$/.exec(location.hash)
 if(llave)recordar(Number(llave[1]),llave[2])
 const pieza=l?.pieza
 if(mios.length||s.enviado)porTraer='cargando'
 if(PRIVADAS.includes(page)&&!(enTaller()&&!vendedora))render()
 else{
  // La página ya está pintada: solo falta lo que depende de este teléfono.
  if(page==='inicio')heroes=cat==='Todos'&&!query?visibles().filter(p=>!p.redonda).slice(0,4).map(p=>p.id):[]
  cabecera()
  for(const id of s.favoritos)for(const el of document.querySelectorAll('[data-a="fav:'+id+'"]'))el.setAttribute('aria-pressed','true')
  observar();desplazado()
  verPestana()
 }
 if(pieza!==undefined){
  eleccion=pieza
  modal.removeAttribute('open');modal.classList.add('quieta')
  modal.querySelector('.top [data-a=cerrar]').outerHTML=botonCerrar()
  mostrar();anotar({hoja:1,pieza,directa:1},false)
  modal.querySelector('.pieFicha').innerHTML=botonAnadir(pieza)
  requestAnimationFrame(()=>requestAnimationFrame(()=>modal.classList.remove('quieta')))
 }else anotar({},false)
 programar()
 if(page==='inicio'&&cat==='Todos'&&!query&&pieza===undefined)entrada()
 else document.documentElement.classList.remove('abre','cortina')
 if(mios.length||enTaller()&&vendedora||page==='pedidos')refrescar()
 setInterval(()=>{if(!document.hidden&&!modal.open&&(enTaller()&&vendedora||page==='pedidos'&&(porTraer||s.pedidos.some(activo))))refrescar()},10000)
}
function empezarEnArchivo(){
 s=cargar()
 $('footer').innerHTML=vistaPie()
 change(c=>caducar(c))
 try{render()}
 catch(err){
  console.warn('No se pudo restaurar el estado de la demo.',err)
  s=inicial()
  render()
  aviso('Se abrió el catálogo inicial. No se pudieron recuperar los datos locales.')
 }
 anotar({},false)
 entrada()
}
if(web)empezarEnWeb()
else empezarEnArchivo()
;
// Con la portada ya quieta, se adelantan las demás fotos para que al deslizar estén puestas.
addEventListener("load",()=>setTimeout(()=>{for(const i of document.querySelectorAll("img[loading=lazy]"))i.loading="eager"},1500))
;
})()