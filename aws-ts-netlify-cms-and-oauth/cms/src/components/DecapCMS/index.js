import CMS from "decap-cms-app";
import React from "react";

const DecapCMS = () => {
  React.useEffect(() => {
    console.log(`CMS [${process.env.NODE_ENV}]`, CMS );

    CMS.init();
  });

  return <div id="nc-root" />;
};

export default DecapCMS;
