
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "apartado_items": {
                  Row: {
                    "apartado_id": string,"cantidad": number,"codigo": string,"id": number,"nombre": string,"precio": number,"producto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "apartado_id": string,"cantidad": number,"codigo": string,"id"?: never,"nombre": string,"precio": number,"producto_id": string
                  }
                  Update: {
                    "apartado_id"?: string,"cantidad"?: number,"codigo"?: string,"id"?: never,"nombre"?: string,"precio"?: number,"producto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "apartado_items_apartado_id_fkey"
      columns: ["apartado_id"]
isOneToOne: false
      referencedRelation: "apartados"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apartado_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apartado_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "apartado_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "apartado_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apartado_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    }
                  ]
                },"apartados": {
                  Row: {
                    "cerrado_en": string | null,"cerrado_por": string | null,"confirmado_en": string | null,"confirmado_por": string | null,"creado_en": string,"estado": string,"expira_en": string,"id": string,"motivo": string | null,"nombre": string,"nota": string | null,"numero": number,"origen_hash": string | null,"venta_id": string | null,"whatsapp": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cerrado_en"?: string | null,"cerrado_por"?: string | null,"confirmado_en"?: string | null,"confirmado_por"?: string | null,"creado_en"?: string,"estado"?: string,"expira_en": string,"id"?: string,"motivo"?: string | null,"nombre": string,"nota"?: string | null,"numero"?: never,"origen_hash"?: string | null,"venta_id"?: string | null,"whatsapp": string
                  }
                  Update: {
                    "cerrado_en"?: string | null,"cerrado_por"?: string | null,"confirmado_en"?: string | null,"confirmado_por"?: string | null,"creado_en"?: string,"estado"?: string,"expira_en"?: string,"id"?: string,"motivo"?: string | null,"nombre"?: string,"nota"?: string | null,"numero"?: never,"origen_hash"?: string | null,"venta_id"?: string | null,"whatsapp"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "apartados_cerrado_por_fkey"
      columns: ["cerrado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apartados_confirmado_por_fkey"
      columns: ["confirmado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "apartados_venta_id_fkey"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                },"caja_movimientos": {
                  Row: {
                    "anulado_en": string | null,"anulado_por": string | null,"creado_en": string,"creado_por": string | null,"dia": string,"id": string,"monto": number,"motivo": string,"tipo": string,"venta_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "anulado_en"?: string | null,"anulado_por"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"dia"?: string,"id": string,"monto": number,"motivo": string,"tipo": string,"venta_id"?: string | null
                  }
                  Update: {
                    "anulado_en"?: string | null,"anulado_por"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"dia"?: string,"id"?: string,"monto"?: number,"motivo"?: string,"tipo"?: string,"venta_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "caja_movimientos_venta_id_fkey"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                },"categorias": {
                  Row: {
                    "activa": boolean,"es_grupal_default": boolean,"es_joyeria": boolean,"nombre": string,"orden": number,"prefijo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activa"?: boolean,"es_grupal_default"?: boolean,"es_joyeria"?: boolean,"nombre": string,"orden"?: number,"prefijo": string
                  }
                  Update: {
                    "activa"?: boolean,"es_grupal_default"?: boolean,"es_joyeria"?: boolean,"nombre"?: string,"orden"?: number,"prefijo"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cierres_caja": {
                  Row: {
                    "cerrado_en": string,"cerrado_por": string | null,"dia": string,"diferencia": number | null,"efectivo_contado": number | null,"efectivo_entradas": number,"efectivo_esperado": number,"efectivo_salidas": number,"efectivo_ventas": number,"fondo_inicial": number | null,"id": string,"nota": string | null,"num_anuladas": number,"num_ventas": number,"total_ventas": number,"totales_por_metodo": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "cerrado_en"?: string,"cerrado_por"?: string | null,"dia": string,"diferencia"?: number | null,"efectivo_contado"?: number | null,"efectivo_entradas"?: number,"efectivo_esperado": number,"efectivo_salidas"?: number,"efectivo_ventas": number,"fondo_inicial"?: number | null,"id"?: string,"nota"?: string | null,"num_anuladas"?: number,"num_ventas": number,"total_ventas": number,"totales_por_metodo": NonNullable<Json>
                  }
                  Update: {
                    "cerrado_en"?: string,"cerrado_por"?: string | null,"dia"?: string,"diferencia"?: number | null,"efectivo_contado"?: number | null,"efectivo_entradas"?: number,"efectivo_esperado"?: number,"efectivo_salidas"?: number,"efectivo_ventas"?: number,"fondo_inicial"?: number | null,"id"?: string,"nota"?: string | null,"num_anuladas"?: number,"num_ventas"?: number,"total_ventas"?: number,"totales_por_metodo"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"configuracion": {
                  Row: {
                    "actualizado_en": string,"clave": string,"descripcion": string | null,"valor": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"clave": string,"descripcion"?: string | null,"valor": NonNullable<Json>
                  }
                  Update: {
                    "actualizado_en"?: string,"clave"?: string,"descripcion"?: string | null,"valor"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"importaciones": {
                  Row: {
                    "archivo_hash": string | null,"archivo_nombre": string,"creado_en": string,"errores": NonNullable<Json>,"estado": string,"id": string,"resumen": NonNullable<Json>,"tipo": string,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archivo_hash"?: string | null,"archivo_nombre": string,"creado_en"?: string,"errores"?: NonNullable<Json>,"estado"?: string,"id"?: string,"resumen"?: NonNullable<Json>,"tipo": string,"usuario_id"?: string | null
                  }
                  Update: {
                    "archivo_hash"?: string | null,"archivo_nombre"?: string,"creado_en"?: string,"errores"?: NonNullable<Json>,"estado"?: string,"id"?: string,"resumen"?: NonNullable<Json>,"tipo"?: string,"usuario_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"modelos": {
                  Row: {
                    "actualizado_en": string,"categoria": string | null,"creado_en": string,"descripcion": string | null,"id": string,"nombre": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"categoria"?: string | null,"creado_en"?: string,"descripcion"?: string | null,"id"?: string,"nombre": string,"slug": string
                  }
                  Update: {
                    "actualizado_en"?: string,"categoria"?: string | null,"creado_en"?: string,"descripcion"?: string | null,"id"?: string,"nombre"?: string,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "modelos_categoria_fkey"
      columns: ["categoria"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["prefijo"]
    }
                  ]
                },"movimientos_inventario": {
                  Row: {
                    "cantidad": number,"costo_unitario": number | null,"creado_en": string,"etiquetas_impresas_en": string | null,"etiquetas_pegadas": number,"fecha": string,"id": number,"importacion_id": string | null,"motivo": string | null,"operacion_id": string | null,"producto_id": string,"tipo": string,"usuario_id": string | null,"venta_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"costo_unitario"?: number | null,"creado_en"?: string,"etiquetas_impresas_en"?: string | null,"etiquetas_pegadas"?: number,"fecha"?: string,"id"?: never,"importacion_id"?: string | null,"motivo"?: string | null,"operacion_id"?: string | null,"producto_id": string,"tipo": string,"usuario_id"?: string | null,"venta_id"?: string | null
                  }
                  Update: {
                    "cantidad"?: number,"costo_unitario"?: number | null,"creado_en"?: string,"etiquetas_impresas_en"?: string | null,"etiquetas_pegadas"?: number,"fecha"?: string,"id"?: never,"importacion_id"?: string | null,"motivo"?: string | null,"operacion_id"?: string | null,"producto_id"?: string,"tipo"?: string,"usuario_id"?: string | null,"venta_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimientos_importacion_fk"
      columns: ["importacion_id"]
isOneToOne: false
      referencedRelation: "importaciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "movimientos_venta_fk"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "activo": boolean,"actualizado_en": string,"creado_en": string,"id": string,"nombre": string,"rol": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_en"?: string,"creado_en"?: string,"id": string,"nombre": string,"rol": string
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_en"?: string,"creado_en"?: string,"id"?: string,"nombre"?: string,"rol"?: string
                  }
                  Relationships: [
                    
                  ]
                },"producto_fotos": {
                  Row: {
                    "alto": number | null,"ancho": number | null,"creado_en": string,"id": string,"orden": number,"origen": string,"producto_id": string,"publica": boolean,"ruta": string,"ruta_catalogo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alto"?: number | null,"ancho"?: number | null,"creado_en"?: string,"id"?: string,"orden"?: number,"origen"?: string,"producto_id": string,"publica"?: boolean,"ruta": string,"ruta_catalogo"?: string | null
                  }
                  Update: {
                    "alto"?: number | null,"ancho"?: number | null,"creado_en"?: string,"id"?: string,"orden"?: number,"origen"?: string,"producto_id"?: string,"publica"?: boolean,"ruta"?: string,"ruta_catalogo"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    }
                  ]
                },"productos": {
                  Row: {
                    "actualizado_en": string,"archivado_en": string | null,"categoria": string,"codigo": string,"color": string | null,"costo_unitario": number | null,"creado_en": string,"creado_por": string | null,"descripcion": string | null,"descripcion_borrador": string | null,"descripcion_estado": string,"es_grupal": boolean,"estado": string,"fecha_ingreso": string | null,"id": string,"material": string | null,"modelo_id": string | null,"nombre": string,"notas": string | null,"numero": number,"origen": string | null,"piedra_nombre": string | null,"precio_venta": number,"proveedor_id": string | null,"stock_minimo": number,"sufijo": string | null,"tipo_piedra": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"archivado_en"?: string | null,"categoria"?: never,"codigo": string,"color"?: string | null,"costo_unitario"?: number | null,"creado_en"?: string,"creado_por"?: string | null,"descripcion"?: string | null,"descripcion_borrador"?: string | null,"descripcion_estado"?: string,"es_grupal": boolean,"estado"?: string,"fecha_ingreso"?: string | null,"id"?: string,"material"?: string | null,"modelo_id"?: string | null,"nombre": string,"notas"?: string | null,"numero"?: never,"origen"?: string | null,"piedra_nombre"?: string | null,"precio_venta": number,"proveedor_id"?: string | null,"stock_minimo"?: number,"sufijo"?: never,"tipo_piedra"?: string
                  }
                  Update: {
                    "actualizado_en"?: string,"archivado_en"?: string | null,"categoria"?: never,"codigo"?: string,"color"?: string | null,"costo_unitario"?: number | null,"creado_en"?: string,"creado_por"?: string | null,"descripcion"?: string | null,"descripcion_borrador"?: string | null,"descripcion_estado"?: string,"es_grupal"?: boolean,"estado"?: string,"fecha_ingreso"?: string | null,"id"?: string,"material"?: string | null,"modelo_id"?: string | null,"nombre"?: string,"notas"?: string | null,"numero"?: never,"origen"?: string | null,"piedra_nombre"?: string | null,"precio_venta"?: number,"proveedor_id"?: string | null,"stock_minimo"?: number,"sufijo"?: never,"tipo_piedra"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "productos_categoria_fkey"
      columns: ["categoria"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["prefijo"]
    },{
      foreignKeyName: "productos_modelo_id_fkey"
      columns: ["modelo_id"]
isOneToOne: false
      referencedRelation: "modelos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "productos_proveedor_id_fkey"
      columns: ["proveedor_id"]
isOneToOne: false
      referencedRelation: "proveedores"
      referencedColumns: ["id"]
    }
                  ]
                },"proveedores": {
                  Row: {
                    "activo": boolean,"actualizado_en": string,"creado_en": string,"id": string,"nombre": string,"notas": string | null,"telefono": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"actualizado_en"?: string,"creado_en"?: string,"id"?: string,"nombre": string,"notas"?: string | null,"telefono"?: string | null
                  }
                  Update: {
                    "activo"?: boolean,"actualizado_en"?: string,"creado_en"?: string,"id"?: string,"nombre"?: string,"notas"?: string | null,"telefono"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"venta_items": {
                  Row: {
                    "cantidad": number,"codigo": string,"costo_unitario": number | null,"descuento": number,"id": number,"iva_incluido": number,"nombre": string,"precio_unitario": number,"producto_id": string,"total_linea": number,"venta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cantidad": number,"codigo": string,"costo_unitario"?: number | null,"descuento"?: number,"id"?: never,"iva_incluido"?: number,"nombre": string,"precio_unitario": number,"producto_id": string,"total_linea": number,"venta_id": string
                  }
                  Update: {
                    "cantidad"?: number,"codigo"?: string,"costo_unitario"?: number | null,"descuento"?: number,"id"?: never,"iva_incluido"?: number,"nombre"?: string,"precio_unitario"?: number,"producto_id"?: string,"total_linea"?: number,"venta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "venta_items_venta_id_fkey"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                },"venta_pagos": {
                  Row: {
                    "id": number,"metodo": string,"monto": number,"venta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"metodo": string,"monto": number,"venta_id": string
                  }
                  Update: {
                    "id"?: never,"metodo"?: string,"monto"?: number,"venta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "venta_pagos_venta_id_fkey"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                },"ventas": {
                  Row: {
                    "anulada_en": string | null,"anulada_por": string | null,"apartado_id": string | null,"cambio": number | null,"canal": string,"cliente_id": string | null,"creado_en": string,"descuento_tipo": string | null,"descuento_total": number,"descuento_valor": number,"dia": string,"encargo_id": string | null,"estado": string,"fecha": string,"id": string,"importacion_id": string | null,"iva_incluido": number,"monto_recibido": number | null,"motivo_anulacion": string | null,"nota": string | null,"numero": number,"origen": string,"stock_insuficiente": boolean,"subtotal": number,"total": number,"usuario_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "anulada_en"?: string | null,"anulada_por"?: string | null,"apartado_id"?: string | null,"cambio"?: number | null,"canal"?: string,"cliente_id"?: string | null,"creado_en"?: string,"descuento_tipo"?: string | null,"descuento_total"?: number,"descuento_valor"?: number,"dia"?: never,"encargo_id"?: string | null,"estado"?: string,"fecha"?: string,"id": string,"importacion_id"?: string | null,"iva_incluido"?: number,"monto_recibido"?: number | null,"motivo_anulacion"?: string | null,"nota"?: string | null,"numero"?: never,"origen"?: string,"stock_insuficiente"?: boolean,"subtotal": number,"total": number,"usuario_id"?: string | null
                  }
                  Update: {
                    "anulada_en"?: string | null,"anulada_por"?: string | null,"apartado_id"?: string | null,"cambio"?: number | null,"canal"?: string,"cliente_id"?: string | null,"creado_en"?: string,"descuento_tipo"?: string | null,"descuento_total"?: number,"descuento_valor"?: number,"dia"?: never,"encargo_id"?: string | null,"estado"?: string,"fecha"?: string,"id"?: string,"importacion_id"?: string | null,"iva_incluido"?: number,"monto_recibido"?: number | null,"motivo_anulacion"?: string | null,"nota"?: string | null,"numero"?: never,"origen"?: string,"stock_insuficiente"?: boolean,"subtotal"?: number,"total"?: number,"usuario_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ventas_apartado_fk"
      columns: ["apartado_id"]
isOneToOne: false
      referencedRelation: "apartados"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ventas_importacion_fk"
      columns: ["importacion_id"]
isOneToOne: false
      referencedRelation: "importaciones"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "v_cierres_vigentes": {
                  Row: {
                    "cerrado_en": string,"cerrado_por": string | null,"dia": string,"diferencia": number | null,"efectivo_contado": number | null,"efectivo_entradas": number,"efectivo_esperado": number,"efectivo_salidas": number,"efectivo_ventas": number,"fondo_inicial": number | null,"id": string,"nota": string | null,"num_anuladas": number,"num_ventas": number,"total_ventas": number,"totales_por_metodo": NonNullable<Json>,"veces_cerrado": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_etiquetas_pendientes": {
                  Row: {
                    "codigo": string,"nombre": string,"piezas_pendientes": number | null,"precio_venta": number,"producto_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_etiquetas_todo_stock": {
                  Row: {
                    "codigo": string,"es_grupal": boolean,"etiquetas": number | null,"formato": string | null,"nombre": string,"precio_venta": number,"producto_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_fotos_por_sincronizar": {
                  Row: {
                    "accion": string | null,"alto": number | null,"ancho": number | null,"creado_en": string,"id": string,"orden": number,"origen": string,"producto_id": string,"publica": boolean,"ruta": string,"ruta_catalogo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "accion"?: never,"alto"?: number | null,"ancho"?: number | null,"creado_en"?: string | null,"id"?: string | null,"orden"?: number | null,"origen"?: string | null,"producto_id"?: string | null,"publica"?: boolean | null,"ruta"?: string | null,"ruta_catalogo"?: string | null
                         }
                        Update: {
                           "accion"?: never,"alto"?: number | null,"ancho"?: number | null,"creado_en"?: string | null,"id"?: string | null,"orden"?: number | null,"origen"?: string | null,"producto_id"?: string | null,"publica"?: boolean | null,"ruta"?: string | null,"ruta_catalogo"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producto_fotos_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    }
                  ]
                },"v_movimientos": {
                  Row: {
                    "cantidad": number,"costo_unitario": number | null,"fecha": string,"id": number,"motivo": string | null,"producto_id": string,"tipo": string,"venta_id": string | null,"venta_numero": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_inventario_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "movimientos_venta_fk"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                },"v_productos": {
                  Row: {
                    "actualizado_en": string,"archivado_en": string | null,"categoria": string,"categoria_nombre": string,"codigo": string,"color": string | null,"costo_unitario": number | null,"creado_en": string,"creado_por": string | null,"descripcion": string | null,"descripcion_borrador": string | null,"descripcion_estado": string,"disponible": number | null,"es_grupal": boolean,"estado": string,"fecha_ingreso": string | null,"foto_principal": string | null,"fotos_publicas": number | null,"fotos_total": number | null,"id": string,"margen_pct": number | null,"material": string | null,"modelo_id": string | null,"modelo_nombre": string | null,"nombre": string,"notas": string | null,"numero": number,"origen": string | null,"piedra_nombre": string | null,"precio_venta": number,"proveedor_id": string | null,"proveedor_nombre": string | null,"reservado": number | null,"stock_bajo": boolean | null,"stock_fisico": number | null,"stock_minimo": number,"stock_negativo": boolean | null,"sufijo": string | null,"tipo_piedra": string,"valor_costo": number | null,"valor_venta": number | null,"visible_web": boolean | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "productos_categoria_fkey"
      columns: ["categoria"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["prefijo"]
    },{
      foreignKeyName: "productos_modelo_id_fkey"
      columns: ["modelo_id"]
isOneToOne: false
      referencedRelation: "modelos"
      referencedColumns: ["id"]
    }
                  ]
                },"v_stock": {
                  Row: {
                    "disponible": number | null,"producto_id": string,"reservado": number | null,"stock_fisico": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_valor_inventario": {
                  Row: {
                    "piezas": number | null,"productos_con_stock": number | null,"valor_costo": number | null,"valor_venta": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"v_venta_items": {
                  Row: {
                    "cantidad": number,"codigo": string,"descuento": number,"id": number,"nombre": string,"precio_unitario": number,"producto_id": string,"total_linea": number,"venta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "cantidad"?: number | null,"codigo"?: string | null,"descuento"?: number | null,"id"?: number | null,"nombre"?: string | null,"precio_unitario"?: number | null,"producto_id"?: string | null,"total_linea"?: number | null,"venta_id"?: string | null
                         }
                        Update: {
                           "cantidad"?: number | null,"codigo"?: string | null,"descuento"?: number | null,"id"?: number | null,"nombre"?: string | null,"precio_unitario"?: number | null,"producto_id"?: string | null,"total_linea"?: number | null,"venta_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_pendientes"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_etiquetas_todo_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_productos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "venta_items_producto_id_fkey"
      columns: ["producto_id"]
isOneToOne: false
      referencedRelation: "v_stock"
      referencedColumns: ["producto_id"]
    },{
      foreignKeyName: "venta_items_venta_id_fkey"
      columns: ["venta_id"]
isOneToOne: false
      referencedRelation: "ventas"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "ajustar_stock":
{ Args: { "p_delta": number,"p_motivo": string,"p_operacion_id"?: string,"p_producto_id": string }; Returns: number
                           },
"anular_movimiento_caja":
{ Args: { "p_id": string }; Returns: undefined
                           },
"anular_venta":
{ Args: { "p_devuelto_efectivo"?: boolean,"p_motivo"?: string,"p_venta_id": string }; Returns: Json
                           },
"apartado_vigente":
{ Args: { "p_estado": string,"p_expira": string }; Returns: boolean
                           },
"apartar":
{ Args: { "p_items": Json,"p_nombre": string,"p_nota"?: string,"p_total_esperado": number,"p_whatsapp": string }; Returns: Json
                           },
"catalogo_producto":
{ Args: { "p_codigo": string }; Returns: Json
                           },
"catalogo_productos":
{ Args: Record<PropertyKey, never>; Returns: {
              "categoria": string,"categoria_nombre": string,"codigo": string,"color": string,"descripcion": string,"disponible": number,"es_grupal": boolean,"fotos": (string)[],"hecha_a_mano": boolean,"ingreso": string,"material": string,"modelo": string,"modelo_slug": string,"nombre": string,"piedra_nombre": string,"precio": number,"tipo_piedra": string
            }[]
                           },
"catalogo_tienda":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"cerrar_caja":
{ Args: { "p_dia"?: string,"p_efectivo_contado"?: number,"p_esperado"?: number,"p_fondo_inicial"?: number,"p_nota"?: string }; Returns: Json
                           },
"cobrar_apartado":
{ Args: { "p_apartado_id": string,"p_descuento_tipo"?: string,"p_descuento_valor"?: number,"p_metodo_pago": string,"p_monto_recibido"?: number,"p_nota"?: string,"p_total_esperado": number,"p_venta_id": string }; Returns: Json
                           },
"cobrar_venta":
{ Args: { "p_canal"?: string,"p_descuento_tipo"?: string,"p_descuento_valor"?: number,"p_items": Json,"p_metodo_pago": string,"p_monto_recibido"?: number,"p_nota"?: string,"p_total_esperado": number,"p_venta_id": string }; Returns: Json
                           },
"config_texto":
{ Args: { "p_clave": string }; Returns: string
                           },
"confirmar_apartado":
{ Args: { "p_id": string }; Returns: undefined
                           },
"contar_stock":
{ Args: { "p_contado": number,"p_motivo"?: string,"p_operacion_id"?: string,"p_producto_id": string }; Returns: number
                           },
"crear_apartado":
{ Args: { "p_items": Json,"p_nombre": string,"p_nota"?: string,"p_whatsapp": string }; Returns: Json
                           },
"dia_sv":
{ Args: { "p_instante": string }; Returns: string
                           },
"eliminar_producto":
{ Args: { "p_id": string }; Returns: {
              "ruta": string,"ruta_catalogo": string
            }[]
                           },
"es_gestor":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"es_personal":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"es_servicio":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"exigir_gestor":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"exigir_personal":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"exigir_total":
{ Args: { "p_esperado": number,"p_venta": Json }; Returns: Json
                           },
"guardar_meta_mensual":
{ Args: { "p_monto": number }; Returns: undefined
                           },
"guardar_producto":
{ Args: { "p_datos": Json,"p_id"?: string,"p_stock_inicial"?: number }; Returns: string
                           },
"hoy_sv":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"importar_inventario":
{ Args: { "p_archivo_hash": string,"p_archivo_nombre": string,"p_productos": Json,"p_reporte"?: Json,"p_ventas"?: Json }; Returns: Json
                           },
"liberar_apartado":
{ Args: { "p_id": string,"p_motivo"?: string }; Returns: undefined
                           },
"marcar_etiquetas_impresas":
{ Args: { "p_producto_ids": (string)[] }; Returns: number
                           },
"marcar_etiquetas_pegadas":
{ Args: { "p_items": Json }; Returns: number
                           },
"operacion_repetida":
{ Args: { "p_operacion_id": string }; Returns: boolean
                           },
"registrar_entrada":
{ Args: { "p_fecha"?: string,"p_items": Json,"p_nota"?: string,"p_operacion_id"?: string }; Returns: number
                           },
"registrar_movimiento_caja":
{ Args: { "p_dia"?: string,"p_id": string,"p_monto": number,"p_motivo": string,"p_tipo": string }; Returns: undefined
                           },
"registrar_venta":
{ Args: { "p_canal"?: string,"p_descuento_tipo"?: string,"p_descuento_valor"?: number,"p_items": Json,"p_metodo_pago": string,"p_monto_recibido"?: number,"p_nota"?: string,"p_venta_id": string }; Returns: Json
                           },
"resumen_caja":
{ Args: { "p_dia"?: string,"p_fondo_inicial"?: number }; Returns: Json
                           },
"resumen_negocio":
{ Args: { "p_desde": string,"p_hasta": string }; Returns: Json
                           },
"resumen_totales":
{ Args: { "p_desde": string,"p_hasta": string }; Returns: Json
                           },
"rol_actual":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"siguiente_codigo":
{ Args: { "p_prefijo": string }; Returns: string
                           },
"slug_texto":
{ Args: { "p": string }; Returns: string
                           },
"stock_fisico":
{ Args: { "p_producto_id": string }; Returns: number
                           },
"vender_apartado":
{ Args: { "p_apartado_id": string,"p_descuento_tipo"?: string,"p_descuento_valor"?: number,"p_metodo_pago": string,"p_monto_recibido"?: number,"p_nota"?: string,"p_venta_id": string }; Returns: Json
                           },
"venta_resumen":
{ Args: { "p_venta_id": string }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
