/** Money every player starts with, in K$. */
export const START_MONEY = 1500;
/** Paid by the bank for passing or landing on the start square, in K$. */
export const START_BONUS = 200;
/** Fee to leave jail, in K$. */
export const JAIL_FEE = 50;
/** The 3rd failed jail roll forces the fee. */
export const MAX_JAIL_ATTEMPTS = 3;
/** The 3rd double in a row sends the player to jail. */
export const MAX_DOUBLES = 3;
/** Houses in the bank's supply at the start. */
export const HOUSE_SUPPLY = 32;
/** Hotels in the bank's supply at the start. */
export const HOTEL_SUPPLY = 12;
/** Building level of a hotel. */
export const HOTEL_LEVEL = 5;
/** A mortgage pays this share of the price. */
export const MORTGAGE_PERCENT = 50;
/** Interest on a mortgage, as a share of its value. */
export const MORTGAGE_INTEREST_PERCENT = 10;
/** Interest per received mortgaged square in a trade, as a share of its mortgage value. */
export const TRADE_INTEREST_PERCENT = 10;
/** Share of the house cost refunded when a building is sold. */
export const BUILDING_REFUND_PERCENT = 50;
/** Number of events kept in the state log. */
export const EVENT_LOG_SIZE = 30;
/** Lowest bid in an auction, in K$. */
export const AUCTION_MIN_BID = 10;
/** Minimum raise over the highest bid, in K$; any whole amount from there up is allowed. */
export const AUCTION_STEP = 10;
/** Ferry rent by the number of ferries the owner holds (index 0 = one ferry), in K$. */
export const FERRY_RENTS = [25, 50, 100, 200] as const;
/** Utility rent = dice total × factor, by the number of utilities the owner holds (index 0 = one). */
export const UTILITY_MULTIPLIERS = [4, 10] as const;
/** A "nearest ferry" card multiplies the ferry rent by this. */
export const CARD_FERRY_RENT_MULTIPLIER = 2;
/** A "nearest utility" card: the player rolls again and pays this factor × the new dice total. */
export const CARD_UTILITY_DICE_MULTIPLIER = 10;
