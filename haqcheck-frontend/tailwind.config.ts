import type { Config } from 'tailwindcss';
const config: Config = { content: ['./app/**/*.{js,ts,jsx,tsx,mdx}','./components/**/*.{js,ts,jsx,tsx,mdx}'], theme: { extend: { colors: { brand: { 50:'#effaf5',100:'#d8f3e5',500:'#159765',600:'#107a52',700:'#0d6243',900:'#123b2d' } }, fontFamily: { urdu:['Noto Nastaliq Urdu','serif'] } } }, plugins: [] };
export default config;
