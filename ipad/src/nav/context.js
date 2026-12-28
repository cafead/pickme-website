import { createContext, useContext } from 'react';

// { go(part, page, params), at, width (of the space right of the list), setBare(true) = fill the whole screen }
export const Nav = createContext({ go: () => {}, at: 'home', width: 800, setBare: () => {} });
export const useNav = () => useContext(Nav);
