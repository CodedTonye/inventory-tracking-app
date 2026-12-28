package com.inventory.inventorytrackingapp.util;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Validates that a non-blank business or user name contains at least 3 letters and no control characters. */
@Documented
@Constraint(validatedBy = ValidName.Validator.class)
@Target({ElementType.FIELD, ElementType.RECORD_COMPONENT, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidName {

    String message() default "must have at least 3 letters before any space (e.g. Ada Obi)";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<ValidName, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            // Leave null/blank checks to @NotBlank so only one clear error message is returned.
            if (value == null || value.isBlank()) {
                return true;
            }
            return Names.isValid(value);
        }
    }
}
