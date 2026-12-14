declare module 'react' { const R: any; export default R; export function useState<T = any>(v?: any): [any, any]; export function useEffect(f: any, d?: any): void; export function useRef<T = any>(v?: any): any; export function useCallback<T>(f: T, d: any): T; export function useContext(c: any): any; export function createContext<T>(v: T): any; }
declare module 'react/jsx-runtime' { export const jsx: any, jsxs: any, Fragment: any; }
declare module 'react-dom/client' { export const createRoot: any; }
declare module 'react-icons/lu';
declare namespace JSX { interface IntrinsicElements { [k: string]: any } interface IntrinsicAttributes { key?: any } interface ElementChildrenAttribute { children: {} } }
declare namespace React { type FormEvent = any }
