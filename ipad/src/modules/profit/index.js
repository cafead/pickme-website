import { TrendingUp } from '../../ui/icons';
import Profit from './Profit';
import { DishPage } from './Dish';
import Recipe from './Recipe';
import { IngredientPage } from './Ingredient';

export default { id: 'profit', name: 'Profit', hint: 'Profit per dish and the real daily profit', group: 'money', icon: TrendingUp, screens: { main: Profit, dish: DishPage, recipe: Recipe, ingredient: IngredientPage } };
