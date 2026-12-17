## Demo data

Chen, D. (2012). Online Retail II [Dataset]. UCI Machine Learning Repository.
https://doi.org/10.24432/C5CG6D
Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/

SmartStock extracts 24 gift products from both worksheets of this UK retailer's transaction history. The second sheet takes precedence from 1 December 2010 to avoid double counting the overlap. We keep positive quantities with a positive unit price through 8 December 2011, excluding the final partial day. We sum units per SKU and date, starting on each product's first sale. Missing dates are interpreted as zero sales. The release contains 55,479 contributing lines aggregated into 878,069 units. Product labels were shortened for display. No customer or invoice identifiers are retained.

The sales are historical. On-hand inventory, pack sizes, lead times and replenishment settings are examples, since the source does not record them. They never enter model training. The demo does not estimate today's sales. It includes unusual wholesale orders and holiday closures. Observed sales may understate demand during stockouts.
