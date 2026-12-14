{#- URL-safe key for a city: "rj-rio-de-janeiro". Strips accents so ANP names
    ("SAO PAULO") and IBGE names ("São Paulo") get the same key. -#}
{% macro city_slug(city_name, state) -%}
  concat(
    lower({{ state }}), '-',
    trim(regexp_replace(
      lower(regexp_replace(normalize({{ city_name }}, NFD), r'\pM', '')),
      r'[^a-z0-9]+', '-'
    ), '-')
  )
{%- endmacro %}

{#- Map raw ANP product labels (upper or lower case) to stable app codes. -#}
{% macro app_product_code(product_raw) -%}
  case lower(trim({{ product_raw }}))
    when 'gasolina' then 'gasoline'
    when 'gasolina aditivada' then 'gasoline_premium'
    when 'etanol' then 'ethanol'
    when 'diesel s10' then 'diesel_s10'
    when 'diesel' then 'diesel'
    when 'gnv' then 'cng'
  end
{%- endmacro %}
